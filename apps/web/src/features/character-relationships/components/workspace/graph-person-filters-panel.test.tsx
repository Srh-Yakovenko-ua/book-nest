import type { RelationshipType } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { GraphPersonFiltersPanel } from "./graph-person-filters-panel";

const copy = {
  categories: messages.relationships.categories,
  controls: messages.relationships.graph.controls,
  filters: messages.relationships.workspace.filters,
  lead: messages.relationships.workspace.help.filters,
  networkFilters: messages.relationships.workspace.networkControls.filters,
  types: messages.relationships.types,
};

const FAMILY_TYPES = [
  "biological_parent_of",
  "biological_child_of",
  "adoptive_parent_of",
  "adoptive_child_of",
  "step_parent_of",
  "step_child_of",
  "guardian_of",
  "ward_of",
  "ancestor_of",
  "descendant_of",
  "sibling_of",
  "half_sibling_of",
  "step_sibling_of",
  "twin_of",
  "spouse_of",
  "ex_spouse_of",
  "relative_of",
] as const;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.filters",
});

const TRIGGER_ID = "graph-workspace-filters";

function chipRemoveName(label: string): string {
  return `Прибрати ${label}`;
}

async function chooseOption(dialog: HTMLElement, field: string, option: string) {
  await openList(dialog, field);
  await userEvent.click(await screen.findByRole("option", { name: option }));
  await closeList();
}

async function closeFilters(dialog: HTMLElement) {
  await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.close }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

async function closeList() {
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
}

function filtersTrigger(): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${copy.filters.trigger}`) });
}

async function openFilters(): Promise<HTMLElement> {
  await userEvent.click(filtersTrigger());
  return screen.findByRole("dialog", { name: copy.filters.panel.title });
}

async function openList(dialog: HTMLElement, field: string): Promise<HTMLElement> {
  await userEvent.click(within(dialog).getByRole("button", { name: field }));
  return screen.findByRole("listbox");
}

function renderPanel(overrides: Partial<ComponentProps<typeof GraphPersonFiltersPanel>> = {}) {
  renderWithProviders(
    <GraphPersonFiltersPanel
      categories={[]}
      onChange={vi.fn()}
      onReset={vi.fn()}
      triggerId={TRIGGER_ID}
      types={[]}
      {...overrides}
    />,
  );
}

async function searchTypes(dialog: HTMLElement, text: string): Promise<HTMLElement> {
  const list = await openList(dialog, copy.filters.panel.types);
  await userEvent.type(await screen.findByPlaceholderText(copy.controls.types.search), text);
  return list;
}

describe("GraphPersonFiltersPanel trigger", () => {
  it("opens the link filters as a dialog that says what the filters narrow", async () => {
    renderPanel();

    const dialog = await openFilters();

    expect(dialog).toHaveAccessibleDescription(copy.lead);
  });

  it("counts the committed filters on its trigger", () => {
    renderPanel({ categories: ["family"], types: ["friend_of"] });

    expect(
      screen.getByRole("button", { name: translate("triggerCount", { count: 2 }) }),
    ).toBeInTheDocument();
  });

  it("names its trigger by the label alone and shows no count without committed filters", () => {
    renderPanel({ categories: [], types: [] });

    const trigger = screen.getByRole("button", { name: copy.filters.trigger });

    expect(trigger).toHaveTextContent(new RegExp(`^${copy.filters.trigger}$`));
  });

  it("shows the committed count in a badge hidden from the accessible name", () => {
    renderPanel({ categories: ["family"], types: ["friend_of", "enemy_of"] });

    const trigger = screen.getByRole("button", { name: translate("triggerCount", { count: 3 }) });

    expect(within(trigger).getByText("3")).toHaveAttribute("aria-hidden", "true");
  });

  it("keeps the visible label beside the count badge", () => {
    renderPanel({ categories: ["family"], types: ["friend_of", "enemy_of"] });

    const trigger = screen.getByRole("button", { name: translate("triggerCount", { count: 3 }) });

    expect(within(trigger).getByText(copy.filters.trigger)).toBeInTheDocument();
  });
});

describe("GraphPersonFiltersPanel draft", () => {
  it("applies a chosen category once from the apply button", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();

    await chooseOption(dialog, copy.filters.panel.categories, copy.categories.family);
    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({ categories: ["family"], types: [] });
  });

  it("applies the committed categories without the one whose chip was removed in the draft", async () => {
    const onChange = vi.fn();
    renderPanel({ categories: ["family", "romantic"], onChange });
    const dialog = await openFilters();

    await userEvent.click(
      within(dialog).getByRole("button", { name: chipRemoveName(copy.categories.family) }),
    );
    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({ categories: ["romantic"], types: [] });
  });

  it("applies the committed categories without the one chosen again in the list", async () => {
    const onChange = vi.fn();
    renderPanel({ categories: ["family", "romantic"], onChange });
    const dialog = await openFilters();

    await chooseOption(dialog, copy.filters.panel.categories, copy.categories.family);
    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({ categories: ["romantic"], types: [] });
  });

  it("leaves the filters alone while a category is only chosen in the draft", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();

    await chooseOption(dialog, copy.filters.panel.categories, copy.categories.family);

    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows a chosen category as a chip in the draft", async () => {
    renderPanel();
    const dialog = await openFilters();

    await chooseOption(dialog, copy.filters.panel.categories, copy.categories.family);

    expect(
      within(dialog).getByRole("button", { name: chipRemoveName(copy.categories.family) }),
    ).toBeInTheDocument();
  });

  it.each<{ committed: RelationshipType[]; kept: RelationshipType[] }>([
    { committed: ["friend_of"], kept: [] },
    { committed: ["friend_of", "sibling_of"], kept: ["sibling_of"] },
  ])(
    "drops only the types the chosen category excludes from $committed once applied",
    async ({ committed, kept }) => {
      const onChange = vi.fn();
      renderPanel({ onChange, types: committed });
      const dialog = await openFilters();

      await chooseOption(dialog, copy.filters.panel.categories, copy.categories.family);
      await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

      expect(onChange).toHaveBeenCalledExactlyOnceWith({ categories: ["family"], types: kept });
    },
  );

  it("closes the sheet once the filters are applied", async () => {
    renderPanel();
    const dialog = await openFilters();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("returns the focus to its trigger after the filters are applied", async () => {
    renderPanel();
    const trigger = filtersTrigger();
    const dialog = await openFilters();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("closes from its close button without applying the draft", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();
    await chooseOption(dialog, copy.filters.panel.categories, copy.categories.family);

    await closeFilters(dialog);

    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the committed filters again when reopened after closing without applying", async () => {
    renderPanel({ categories: ["romantic"] });
    const first = await openFilters();
    await chooseOption(first, copy.filters.panel.categories, copy.categories.family);
    await closeFilters(first);

    const reopened = await openFilters();

    expect(
      within(reopened).queryByRole("button", { name: chipRemoveName(copy.categories.family) }),
    ).not.toBeInTheDocument();
    expect(
      within(reopened).getByRole("button", { name: chipRemoveName(copy.categories.romantic) }),
    ).toBeInTheDocument();
  });
});

describe("GraphPersonFiltersPanel open callback", () => {
  it("reports the sheet opened from its trigger and closed once the filters are applied", async () => {
    const onOpenChange = vi.fn();
    renderPanel({ onOpenChange });
    const dialog = await openFilters();
    expect(onOpenChange.mock.calls).toEqual([[true]]);

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  it("reports the sheet opened and then closed from its close button", async () => {
    const onOpenChange = vi.fn();
    renderPanel({ onOpenChange });
    const dialog = await openFilters();

    await closeFilters(dialog);

    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });
});

describe("GraphPersonFiltersPanel type list", () => {
  it("narrows the type options to the types whose label matches the search", async () => {
    renderPanel();
    const dialog = await openFilters();

    const list = await searchTypes(dialog, copy.types.friend_of);

    expect(within(list).getAllByRole("option")).toHaveLength(2);
    expect(within(list).getByRole("option", { name: copy.types.friend_of })).toBeInTheDocument();
    expect(
      within(list).getByRole("option", { name: copy.types.best_friend_of }),
    ).toBeInTheDocument();
  });

  it("applies a type chosen through the search", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();
    const list = await searchTypes(dialog, copy.types.friend_of);

    await userEvent.click(within(list).getByRole("option", { name: copy.types.best_friend_of }));
    await closeList();
    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      categories: [],
      types: ["best_friend_of"],
    });
  });

  it("replaces the type options with the empty notice when the search matches no type", async () => {
    renderPanel();
    const dialog = await openFilters();

    const list = await searchTypes(dialog, "zzz");

    expect(within(list).getByText(copy.controls.types.empty)).toBeInTheDocument();
    expect(within(list).queryByRole("option")).not.toBeInTheDocument();
  });

  it("keeps the empty notice away while the search matches types", async () => {
    renderPanel();
    const dialog = await openFilters();

    const list = await searchTypes(dialog, copy.types.friend_of);

    expect(within(list).queryByText(copy.controls.types.empty)).not.toBeInTheDocument();
  });

  it("closes only the type list on Escape and keeps the sheet open", async () => {
    renderPanel();
    const dialog = await openFilters();
    await searchTypes(dialog, copy.types.friend_of);

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: copy.filters.panel.title })).toBeInTheDocument();
  });

  it("closes the sheet on a second Escape without applying the draft", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();
    await openList(dialog, copy.filters.panel.categories);
    await userEvent.click(await screen.findByRole("option", { name: copy.categories.family }));
    await closeList();

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("offers only the family types once the family category is chosen", async () => {
    renderPanel();
    const dialog = await openFilters();
    await chooseOption(dialog, copy.filters.panel.categories, copy.categories.family);

    const list = await openList(dialog, copy.filters.panel.types);

    expect(
      within(list)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(FAMILY_TYPES.map((type) => copy.types[type]));
  });

  it("offers the types of every category while no category is chosen", async () => {
    renderPanel();
    const dialog = await openFilters();

    const list = await openList(dialog, copy.filters.panel.types);

    expect(within(list).getByRole("option", { name: copy.types.friend_of })).toBeInTheDocument();
    expect(within(list).getByRole("option", { name: copy.types.sibling_of })).toBeInTheDocument();
  });

  it("describes the type list with what a type means on the map", async () => {
    renderPanel();
    const dialog = await openFilters();

    expect(
      within(dialog).getByRole("group", { name: copy.filters.panel.types }),
    ).toHaveAccessibleDescription(copy.filters.panel.explanation);
  });

  it("explains the type direction with a type label the list offers", async () => {
    renderPanel();
    const dialog = await openFilters();

    const types = within(dialog).getByRole("group", { name: copy.filters.panel.types });

    expect(types).toHaveAccessibleDescription(
      expect.stringContaining(`«${copy.types.biological_child_of}»`),
    );
    const list = await openList(dialog, copy.filters.panel.types);
    expect(
      within(list).getByRole("option", { name: copy.types.biological_child_of }),
    ).toBeInTheDocument();
  });
});

describe("GraphPersonFiltersPanel network copy", () => {
  it("describes the sheet with the description it is given", async () => {
    renderPanel({
      description: copy.networkFilters.lead,
      typesHint: copy.networkFilters.typesHint,
    });

    const dialog = await openFilters();

    expect(dialog).toHaveAccessibleDescription(copy.networkFilters.lead);
  });

  it("describes the type list with the types hint it is given", async () => {
    renderPanel({
      description: copy.networkFilters.lead,
      typesHint: copy.networkFilters.typesHint,
    });

    const dialog = await openFilters();

    expect(
      within(dialog).getByRole("group", { name: copy.filters.panel.types }),
    ).toHaveAccessibleDescription(copy.networkFilters.typesHint);
  });
});

describe("GraphPersonFiltersPanel reset", () => {
  it("resets the committed filters at once and keeps the sheet open", async () => {
    const onReset = vi.fn();
    renderPanel({ onReset, types: ["friend_of"] });
    const dialog = await openFilters();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.reset }));

    expect(onReset).toHaveBeenCalledOnce();
    expect(screen.getByRole("dialog", { name: copy.filters.panel.title })).toBeInTheDocument();
  });

  it("clears the draft on reset", async () => {
    renderPanel({ categories: ["family"] });
    const dialog = await openFilters();
    expect(
      within(dialog).getByRole("button", { name: chipRemoveName(copy.categories.family) }),
    ).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.reset }));

    expect(
      within(dialog).queryByRole("button", { name: chipRemoveName(copy.categories.family) }),
    ).not.toBeInTheDocument();
  });

  it("keeps the reset focusable but inert while neither the filters nor the draft hold any", async () => {
    const onReset = vi.fn();
    renderPanel({ onReset });
    const dialog = await openFilters();
    const reset = within(dialog).getByRole("button", { name: copy.filters.reset });

    await userEvent.click(reset);

    expect(reset).toBeEnabled();
    expect(reset).toHaveAttribute("aria-disabled", "true");
    expect(onReset).not.toHaveBeenCalled();
  });

  it("offers the reset once only the draft holds a filter", async () => {
    const onReset = vi.fn();
    renderPanel({ onReset });
    const dialog = await openFilters();
    await chooseOption(dialog, copy.filters.panel.categories, copy.categories.family);

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.reset }));

    expect(onReset).toHaveBeenCalledOnce();
  });
});
