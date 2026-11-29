import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { GraphPersonFiltersPanel } from "./graph-person-filters-panel";

const copy = {
  categories: messages.relationships.categories,
  emptyTypes: messages.relationships.graph.controls.types.empty,
  filters: messages.relationships.workspace.filters,
  lead: messages.relationships.workspace.help.filters,
  types: messages.relationships.types,
};

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.filters",
});

const TRIGGER_ID = "graph-workspace-filters";

function categoryCheckbox(dialog: HTMLElement, category: keyof typeof copy.categories) {
  const categories = within(dialog).getByRole("group", { name: copy.filters.panel.categories });
  return within(categories).getByRole("checkbox", { name: copy.categories[category] });
}

async function closeFilters(dialog: HTMLElement) {
  await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.close }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
}

function filtersTrigger(): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^${copy.filters.trigger}`) });
}

async function openFilters(): Promise<HTMLElement> {
  await userEvent.click(filtersTrigger());
  return screen.findByRole("dialog", { name: copy.filters.panel.title });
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

function typeSearch(dialog: HTMLElement): HTMLElement {
  return within(dialog).getByRole("searchbox", { name: copy.filters.panel.searchLabel });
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
});

describe("GraphPersonFiltersPanel draft", () => {
  it("applies a checked category once from the apply button", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();

    await userEvent.click(categoryCheckbox(dialog, "family"));
    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({ categories: ["family"], types: [] });
  });

  it("applies the committed categories without the one unchecked in the draft", async () => {
    const onChange = vi.fn();
    renderPanel({ categories: ["family", "romantic"], onChange });
    const dialog = await openFilters();

    await userEvent.click(categoryCheckbox(dialog, "family"));
    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({ categories: ["romantic"], types: [] });
  });

  it("leaves the filters alone while a category is only checked in the draft", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();

    await userEvent.click(categoryCheckbox(dialog, "family"));

    expect(onChange).not.toHaveBeenCalled();
  });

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
    await userEvent.click(categoryCheckbox(dialog, "family"));

    await closeFilters(dialog);

    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the committed filters again when reopened after closing without applying", async () => {
    renderPanel({ categories: ["romantic"] });
    const first = await openFilters();
    await userEvent.click(categoryCheckbox(first, "family"));
    await closeFilters(first);

    const reopened = await openFilters();

    expect(categoryCheckbox(reopened, "family")).not.toBeChecked();
    expect(categoryCheckbox(reopened, "romantic")).toBeChecked();
  });
});

describe("GraphPersonFiltersPanel type search", () => {
  it("narrows the type list to the types whose label matches the search", async () => {
    renderPanel();
    const dialog = await openFilters();

    await userEvent.type(typeSearch(dialog), copy.types.friend_of);

    const types = within(within(dialog).getByRole("group", { name: copy.filters.panel.types }));
    expect(types.getAllByRole("checkbox")).toHaveLength(2);
    expect(types.getByRole("checkbox", { name: copy.types.friend_of })).toBeInTheDocument();
    expect(types.getByRole("checkbox", { name: copy.types.best_friend_of })).toBeInTheDocument();
  });

  it("applies a type checked through the search", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();

    await userEvent.type(typeSearch(dialog), copy.types.friend_of);
    await userEvent.click(
      within(dialog).getByRole("checkbox", { name: copy.types.best_friend_of }),
    );
    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.panel.apply }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      categories: [],
      types: ["best_friend_of"],
    });
  });

  it("replaces the type list with an empty status when the search matches no type", async () => {
    renderPanel();
    const dialog = await openFilters();

    await userEvent.type(typeSearch(dialog), "zzz");

    expect(within(dialog).getByRole("status")).toHaveTextContent(copy.emptyTypes);
    expect(
      within(dialog).queryByRole("group", { name: copy.filters.panel.types }),
    ).not.toBeInTheDocument();
  });

  it("keeps the type status in place but silent while the search matches types", async () => {
    renderPanel();
    const dialog = await openFilters();

    await userEvent.type(typeSearch(dialog), copy.types.friend_of);

    expect(within(dialog).getByRole("status")).toBeEmptyDOMElement();
  });

  it("clears a filled search on Escape and keeps the sheet open", async () => {
    renderPanel();
    const dialog = await openFilters();
    const search = typeSearch(dialog);
    await userEvent.type(search, "zzz");

    await userEvent.keyboard("{Escape}");

    expect(search).toHaveValue("");
    expect(screen.getByRole("dialog", { name: copy.filters.panel.title })).toBeInTheDocument();
  });

  it("closes on Escape from an empty search without applying the draft", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });
    const dialog = await openFilters();
    await userEvent.click(categoryCheckbox(dialog, "family"));
    await userEvent.click(typeSearch(dialog));

    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onChange).not.toHaveBeenCalled();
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
    expect(
      within(types).getByRole("checkbox", { name: copy.types.biological_child_of }),
    ).toBeInTheDocument();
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
    expect(categoryCheckbox(dialog, "family")).toBeChecked();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.reset }));

    expect(categoryCheckbox(dialog, "family")).not.toBeChecked();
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
    await userEvent.click(categoryCheckbox(dialog, "family"));

    await userEvent.click(within(dialog).getByRole("button", { name: copy.filters.reset }));

    expect(onReset).toHaveBeenCalledOnce();
  });
});
