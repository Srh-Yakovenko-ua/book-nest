import type { RelationshipCategory, RelationshipType } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { GraphActiveFilters } from "./graph-active-filters";

const copy = {
  categories: messages.relationships.categories,
  filters: messages.relationships.workspace.filters,
  types: messages.relationships.types,
};

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.filters",
});

const EIGHT_FILTERS: { categories: RelationshipCategory[]; types: RelationshipType[] } = {
  categories: ["family", "romantic"],
  types: ["friend_of", "enemy_of", "spouse_of", "mentor_of", "ally_of", "rival_of"],
};

const CHIP_NAMES = {
  first: [
    copy.categories.family,
    copy.categories.romantic,
    copy.types.friend_of,
    copy.types.enemy_of,
    copy.types.spouse_of,
    copy.types.mentor_of,
  ].map((label) => translate("remove", { label })),
  rest: [copy.types.ally_of, copy.types.rival_of].map((label) => translate("remove", { label })),
};

function activeFilters(): HTMLElement {
  return screen.getByRole("group", { name: copy.filters.active });
}

function renderFilters(overrides: Partial<ComponentProps<typeof GraphActiveFilters>> = {}) {
  renderWithProviders(
    <GraphActiveFilters
      categories={EIGHT_FILTERS.categories}
      filtersTriggerId="graph-network-filters-trigger"
      onChange={vi.fn()}
      onReset={vi.fn()}
      types={EIGHT_FILTERS.types}
      {...overrides}
    />,
  );
}

describe("GraphActiveFilters", () => {
  it("shows the first six of eight filters and counts the other two on a more button", () => {
    renderFilters();

    for (const name of CHIP_NAMES.first) {
      expect(within(activeFilters()).getByRole("button", { name })).toBeInTheDocument();
    }
    for (const name of CHIP_NAMES.rest) {
      expect(within(activeFilters()).queryByRole("button", { name })).not.toBeInTheDocument();
    }
    expect(
      within(activeFilters()).getByRole("button", { name: translate("moreLabel", { count: 2 }) }),
    ).toHaveTextContent(translate("more", { count: 2 }));
  });

  it("shows all eight filters once the more button is pressed", async () => {
    renderFilters();

    await userEvent.click(
      screen.getByRole("button", { name: translate("moreLabel", { count: 2 }) }),
    );

    for (const name of [...CHIP_NAMES.first, ...CHIP_NAMES.rest]) {
      expect(within(activeFilters()).getByRole("button", { name })).toBeInTheDocument();
    }
    expect(
      screen.queryByRole("button", { name: translate("moreLabel", { count: 2 }) }),
    ).not.toBeInTheDocument();
  });

  it("moves the focus to the first filter the more button revealed", async () => {
    renderFilters();

    await userEvent.click(
      screen.getByRole("button", { name: translate("moreLabel", { count: 2 }) }),
    );

    await waitFor(() =>
      expect(
        within(activeFilters()).getByRole("button", {
          name: translate("remove", { label: copy.types.ally_of }),
        }),
      ).toHaveFocus(),
    );
  });

  it("starts the more button name with the count it shows", () => {
    renderFilters();

    expect(
      within(activeFilters()).getByRole("button", {
        name: (name) => name.startsWith(translate("more", { count: 2 })),
      }),
    ).toHaveTextContent(translate("more", { count: 2 }));
  });

  it("offers no more button for six filters", () => {
    renderFilters({ categories: [], types: EIGHT_FILTERS.types });

    expect(within(activeFilters()).getAllByRole("button")).toHaveLength(7);
  });

  it("removes only the chosen filter", async () => {
    const onChange = vi.fn();
    renderFilters({ onChange });

    await userEvent.click(
      screen.getByRole("button", { name: translate("remove", { label: copy.types.friend_of }) }),
    );

    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      categories: ["family", "romantic"],
      types: ["enemy_of", "spouse_of", "mentor_of", "ally_of", "rival_of"],
    });
  });

  it("resets every filter from its button", async () => {
    const onReset = vi.fn();
    renderFilters({ onReset });

    await userEvent.click(
      within(activeFilters()).getByRole("button", { name: copy.filters.reset }),
    );

    expect(onReset).toHaveBeenCalledOnce();
  });

  it("shows nothing while no filter is active", () => {
    renderFilters({ categories: [], types: [] });

    expect(screen.queryByRole("group", { name: copy.filters.active })).not.toBeInTheDocument();
  });
});
