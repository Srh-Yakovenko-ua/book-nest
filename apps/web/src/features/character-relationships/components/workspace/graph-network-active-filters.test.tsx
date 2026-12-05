import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphNetworkFilterValues } from "../../model/workspace/graph-workspace-params";

import { GraphNetworkActiveFilters } from "./graph-network-active-filters";

const copy = {
  categories: messages.relationships.categories,
  cluster: messages.relationships.workspace.cluster,
  filters: messages.relationships.workspace.filters,
  roles: messages.characters.importance,
};

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.filters",
});

const GROUPS = {
  lannister: { key: "0a0a0a0a-0000-4000-8000-000000000002", label: "House Lannister" },
  stark: { key: "0a0a0a0a-0000-4000-8000-000000000001", label: "House Stark" },
  ungrouped: { key: "none", label: "Без групи" },
} as const;

const NO_FILTERS: GraphNetworkFilterValues = {
  categories: [],
  networkGroups: [],
  networkRoles: [],
  types: [],
};

function activeFilters(): HTMLElement {
  return screen.getByRole("group", { name: copy.filters.active });
}

function removeButton(label: string): HTMLElement {
  return within(activeFilters()).getByRole("button", { name: translate("remove", { label }) });
}

function renderFilters(overrides: Partial<ComponentProps<typeof GraphNetworkActiveFilters>> = {}) {
  renderWithProviders(
    <GraphNetworkActiveFilters
      filtersTriggerId="graph-network-filters-trigger"
      groups={[GROUPS.stark, GROUPS.lannister, GROUPS.ungrouped]}
      onChange={vi.fn()}
      onReset={vi.fn()}
      values={NO_FILTERS}
      {...overrides}
    />,
  );
}

describe("GraphNetworkActiveFilters", () => {
  it("shows one chip with its label for each active group and role", () => {
    renderFilters({
      values: {
        ...NO_FILTERS,
        networkGroups: [GROUPS.stark.key, GROUPS.ungrouped.key],
        networkRoles: ["major"],
      },
    });

    for (const label of [GROUPS.stark.label, GROUPS.ungrouped.label, copy.roles.major]) {
      expect(within(activeFilters()).getByText(label)).toBeInTheDocument();
      expect(removeButton(label)).toBeInTheDocument();
    }
    expect(
      within(activeFilters()).queryByRole("button", {
        name: translate("remove", { label: GROUPS.lannister.label }),
      }),
    ).not.toBeInTheDocument();
  });

  it("keeps the category chips next to the group chips", () => {
    renderFilters({
      values: { ...NO_FILTERS, categories: ["family"], networkGroups: [GROUPS.stark.key] },
    });

    expect(removeButton(copy.categories.family)).toBeInTheDocument();
    expect(removeButton(GROUPS.stark.label)).toBeInTheDocument();
  });

  it("removes only the chosen group and keeps every other filter", async () => {
    const onChange = vi.fn();
    renderFilters({
      onChange,
      values: {
        categories: ["family"],
        networkGroups: [GROUPS.stark.key, GROUPS.lannister.key],
        networkRoles: ["major"],
        types: [],
      },
    });

    await userEvent.click(removeButton(GROUPS.stark.label));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      categories: ["family"],
      networkGroups: [GROUPS.lannister.key],
      networkRoles: ["major"],
      types: [],
    });
  });

  it("removes only the chosen role and keeps every other filter", async () => {
    const onChange = vi.fn();
    renderFilters({
      onChange,
      values: {
        ...NO_FILTERS,
        networkGroups: [GROUPS.stark.key],
        networkRoles: ["central", "major"],
      },
    });

    await userEvent.click(removeButton(copy.roles.major));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      ...NO_FILTERS,
      networkGroups: [GROUPS.stark.key],
      networkRoles: ["central"],
    });
  });

  it("keeps an active group that is no longer offered removable under a neutral label", async () => {
    const onChange = vi.fn();
    renderFilters({
      groups: [],
      onChange,
      values: { ...NO_FILTERS, networkGroups: [GROUPS.stark.key] },
    });

    await userEvent.click(removeButton(copy.cluster.groupHidden));

    expect(onChange).toHaveBeenCalledExactlyOnceWith(NO_FILTERS);
  });

  it("resets every filter from the clear all button", async () => {
    const onReset = vi.fn();
    renderFilters({ onReset, values: { ...NO_FILTERS, networkRoles: ["major"] } });

    await userEvent.click(
      within(activeFilters()).getByRole("button", { name: copy.filters.clearAll }),
    );

    expect(onReset).toHaveBeenCalledOnce();
  });

  it("shows nothing while no filter is active", () => {
    renderFilters();

    expect(screen.queryByRole("group", { name: copy.filters.active })).not.toBeInTheDocument();
  });
});
