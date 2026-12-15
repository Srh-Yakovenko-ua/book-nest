import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { GraphNetworkFilterValues } from "../../model/workspace/graph-workspace-params";

import { GraphNetworkFiltersPanel } from "./graph-network-filters-panel";

const copy = {
  filters: messages.common.filters,
  network: messages.relationships.workspace.networkControls.filters,
  roles: messages.characters.importance,
};

const translateFilters = createTranslator({
  locale: "uk",
  messages,
  namespace: "common.filters",
});

const GROUPS = {
  lannister: { key: "0a0a0a0a-0000-4000-8000-000000000002", label: "House Lannister" },
  stark: { key: "0a0a0a0a-0000-4000-8000-000000000001", label: "House Stark" },
  ungrouped: { key: "none", label: "Без групи" },
} as const;

const GROUP_OPTIONS = [GROUPS.stark, GROUPS.lannister, GROUPS.ungrouped];

const NO_FILTERS: GraphNetworkFilterValues = {
  categories: [],
  networkGroups: [],
  networkRoles: [],
  types: [],
};

async function chooseOption(dialog: HTMLElement, section: string, option: string) {
  await openList(dialog, section);
  await userEvent.click(await screen.findByRole("option", { name: option }));
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
}

async function listedOptions(dialog: HTMLElement, section: string): Promise<string[]> {
  const list = await openList(dialog, section);
  return within(list)
    .getAllByRole("option")
    .map((option) => option.textContent ?? "");
}

async function openFilters(): Promise<HTMLElement> {
  await userEvent.click(
    screen.getByRole("button", { name: new RegExp(`^${copy.filters.trigger}`) }),
  );
  return screen.findByRole("dialog", { name: copy.filters.title });
}

async function openList(dialog: HTMLElement, section: string): Promise<HTMLElement> {
  await userEvent.click(sectionTrigger(dialog, section));
  return screen.findByRole("listbox");
}

function renderPanel(overrides: Partial<ComponentProps<typeof GraphNetworkFiltersPanel>> = {}) {
  renderWithProviders(
    <GraphNetworkFiltersPanel
      groups={GROUP_OPTIONS}
      onChange={vi.fn()}
      onOpenChange={vi.fn()}
      triggerId="graph-network-filters-trigger"
      values={NO_FILTERS}
      {...overrides}
    />,
  );
}

function sectionTrigger(dialog: HTMLElement, section: string): HTMLElement {
  return within(within(dialog).getByRole("group", { name: section })).getByRole("button", {
    name: section,
  });
}

describe("GraphNetworkFiltersPanel", () => {
  it("offers a groups section and a roles section, each with its own list", async () => {
    renderPanel();

    const dialog = await openFilters();

    expect(sectionTrigger(dialog, copy.network.groups.label)).toBeInTheDocument();
    expect(sectionTrigger(dialog, copy.network.roles.label)).toBeInTheDocument();
  });

  it("offers every given group, the ungrouped characters included", async () => {
    renderPanel();
    const dialog = await openFilters();

    const options = await listedOptions(dialog, copy.network.groups.label);

    expect(options).toEqual([GROUPS.stark.label, GROUPS.lannister.label, GROUPS.ungrouped.label]);
  });

  it("keeps offering every group while one group is the active filter", async () => {
    renderPanel({ values: { ...NO_FILTERS, networkGroups: [GROUPS.stark.key] } });
    const dialog = await openFilters();

    const options = await listedOptions(dialog, copy.network.groups.label);

    expect(options).toEqual([GROUPS.stark.label, GROUPS.lannister.label, GROUPS.ungrouped.label]);
  });

  it("offers every story role, the unspecified one included", async () => {
    renderPanel();
    const dialog = await openFilters();

    const options = await listedOptions(dialog, copy.network.roles.label);

    expect(options).toHaveLength(6);
    expect(options).toEqual(
      expect.arrayContaining([
        copy.roles.central,
        copy.roles.major,
        copy.roles.supporting,
        copy.roles.episodic,
        copy.roles.mentioned,
        copy.roles.not_specified,
      ]),
    );
  });

  it("applies a chosen group next to the filters already active", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange, values: { ...NO_FILTERS, categories: ["family"] } });
    const dialog = await openFilters();

    await chooseOption(dialog, copy.network.groups.label, GROUPS.lannister.label);
    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.apply }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      categories: ["family"],
      networkGroups: [GROUPS.lannister.key],
      networkRoles: [],
      types: [],
    });
  });

  it("applies a chosen role", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();

    await chooseOption(dialog, copy.network.roles.label, copy.roles.not_specified);
    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.apply }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      ...NO_FILTERS,
      networkRoles: ["not_specified"],
    });
  });

  it("applies nothing while a group is only chosen in the draft", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();

    await chooseOption(dialog, copy.network.groups.label, GROUPS.stark.label);

    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves the committed filters alone on reset and keeps the sheet open", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange, values: { ...NO_FILTERS, networkGroups: [GROUPS.stark.key] } });
    const dialog = await openFilters();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.reset }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: copy.filters.title })).toBeInTheDocument();
  });

  it("applies the default filters once the reset draft is applied", async () => {
    const onChange = vi.fn();
    renderPanel({
      onChange,
      values: {
        categories: ["family"],
        networkGroups: [GROUPS.stark.key],
        networkRoles: ["major"],
        types: ["sibling_of"],
      },
    });
    const dialog = await openFilters();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.reset }));
    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.apply }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith(NO_FILTERS);
  });

  it("changes nothing when the committed filters are applied unchanged", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange, values: { ...NO_FILTERS, networkGroups: [GROUPS.stark.key] } });
    const dialog = await openFilters();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.apply }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("counts two groups and a role as two active filters on its trigger", () => {
    renderPanel({
      values: {
        ...NO_FILTERS,
        networkGroups: [GROUPS.stark.key, GROUPS.lannister.key],
        networkRoles: ["major"],
      },
    });

    expect(
      screen.getByRole("button", { name: translateFilters("triggerCount", { count: 2 }) }),
    ).toBeInTheDocument();
  });

  it.each([
    ["groups", copy.network.groups.label, copy.network.groups.hint],
    ["roles", copy.network.roles.label, copy.network.roles.hint],
  ] as const)("describes the %s list with its hint", async (_, section, hint) => {
    renderPanel();

    const dialog = await openFilters();

    expect(sectionTrigger(dialog, section)).toHaveAccessibleDescription(hint);
  });
});
