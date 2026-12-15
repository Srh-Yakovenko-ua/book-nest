import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { GraphActiveFilterChip } from "./graph-active-filters";

import { GraphActiveFilters } from "./graph-active-filters";
import { GRAPH_PATH_IDS } from "./graph-path-ids";

type RemovableFiltersProps = {
  filtersTriggerId: string;
  labels: readonly string[];
};

const copy = {
  categories: messages.relationships.categories,
  filters: messages.common.filters,
  types: messages.relationships.types,
};

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "common.filters",
});

const FILTERS_TRIGGER_ID = "graph-network-filters-trigger";

const CHIP_LABELS = [
  copy.categories.family,
  copy.categories.romantic,
  copy.types.friend_of,
  copy.types.enemy_of,
  copy.types.spouse_of,
  copy.types.mentor_of,
  copy.types.ally_of,
  copy.types.rival_of,
];

const CHIP_NAMES = CHIP_LABELS.map((label) => translate("removeFilter", { label }));

function activeFilters(): HTMLElement {
  return screen.getByRole("group", { name: copy.filters.activeLabel });
}

function RemovableFilters({ filtersTriggerId, labels }: RemovableFiltersProps) {
  const [shownLabels, setShownLabels] = useState(labels);

  return (
    <>
      <button id={FILTERS_TRIGGER_ID} type="button">
        {messages.common.filters.trigger}
      </button>
      <h1 id={GRAPH_PATH_IDS.title} tabIndex={-1}>
        {messages.relationships.workspace.path.title}
      </h1>
      <GraphActiveFilters
        chips={toChips(shownLabels, (removed) =>
          setShownLabels((current) => current.filter((label) => label !== removed)),
        )}
        filtersTriggerId={filtersTriggerId}
        onClearAll={() => setShownLabels([])}
      />
    </>
  );
}

function renderFilters(overrides: Partial<ComponentProps<typeof GraphActiveFilters>> = {}) {
  renderWithProviders(
    <GraphActiveFilters
      chips={toChips(CHIP_LABELS)}
      filtersTriggerId={FILTERS_TRIGGER_ID}
      onClearAll={vi.fn()}
      {...overrides}
    />,
  );
}

function renderRemovableFilters({
  filtersTriggerId = FILTERS_TRIGGER_ID,
  labels,
}: {
  filtersTriggerId?: string;
  labels: readonly string[];
}) {
  renderWithProviders(<RemovableFilters filtersTriggerId={filtersTriggerId} labels={labels} />);
}

function toChips(
  labels: readonly string[],
  onRemove: (label: string) => void = vi.fn(),
): GraphActiveFilterChip[] {
  return labels.map((label) => ({ key: label, label, onRemove: () => onRemove(label) }));
}

describe("GraphActiveFilters", () => {
  it("shows every one of eight filters", () => {
    renderFilters();

    for (const name of CHIP_NAMES) {
      expect(within(activeFilters()).getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("offers one remove button per filter of eight and a single reset button", () => {
    renderFilters();

    expect(within(activeFilters()).getAllByRole("button")).toHaveLength(9);
  });

  it("moves the focus to the new last filter once the eighth is removed", async () => {
    renderRemovableFilters({ labels: CHIP_LABELS });

    await userEvent.click(
      screen.getByRole("button", {
        name: translate("removeFilter", { label: copy.types.rival_of }),
      }),
    );

    await waitFor(() =>
      expect(
        within(activeFilters()).getByRole("button", {
          name: translate("removeFilter", { label: copy.types.ally_of }),
        }),
      ).toHaveFocus(),
    );
  });

  it("moves the focus to the filters button once the only filter is removed", async () => {
    renderRemovableFilters({ labels: [copy.types.friend_of] });

    await userEvent.click(
      screen.getByRole("button", {
        name: translate("removeFilter", { label: copy.types.friend_of }),
      }),
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: messages.common.filters.trigger })).toHaveFocus(),
    );
  });

  it("moves the focus to the filters button once every filter is reset", async () => {
    renderRemovableFilters({ labels: CHIP_LABELS });

    await userEvent.click(screen.getByRole("button", { name: copy.filters.clearAll }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: messages.common.filters.trigger })).toHaveFocus(),
    );
  });

  it("moves the focus to the path title once the last path filter is removed", async () => {
    renderRemovableFilters({
      filtersTriggerId: GRAPH_PATH_IDS.title,
      labels: [copy.types.friend_of],
    });

    await userEvent.click(
      screen.getByRole("button", {
        name: translate("removeFilter", { label: copy.types.friend_of }),
      }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: messages.relationships.workspace.path.title }),
      ).toHaveFocus(),
    );
  });

  it("removes only the chosen filter", async () => {
    const onRemove = vi.fn();
    renderFilters({ chips: toChips(CHIP_LABELS, onRemove) });

    await userEvent.click(
      screen.getByRole("button", {
        name: translate("removeFilter", { label: copy.types.friend_of }),
      }),
    );

    expect(onRemove).toHaveBeenCalledExactlyOnceWith(copy.types.friend_of);
  });

  it("shows a filter label as plain text, not as a button", () => {
    renderFilters();

    const label = within(activeFilters()).getByText(copy.types.friend_of);

    expect(
      within(activeFilters()).queryByRole("button", { name: copy.types.friend_of }),
    ).not.toBeInTheDocument();
    expect(within(activeFilters()).getAllByRole("button")).not.toContain(label);
  });

  it("resets every filter from its button", async () => {
    const onClearAll = vi.fn();
    renderFilters({ onClearAll });

    await userEvent.click(
      within(activeFilters()).getByRole("button", { name: copy.filters.clearAll }),
    );

    expect(onClearAll).toHaveBeenCalledOnce();
  });

  it("shows nothing while no filter is active", () => {
    renderFilters({ chips: [] });

    expect(screen.queryByRole("group", { name: copy.filters.activeLabel })).not.toBeInTheDocument();
  });
});
