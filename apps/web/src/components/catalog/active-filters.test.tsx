import "@testing-library/jest-dom/vitest";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { FilterTrigger } from "@/components/filters/filter-trigger";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { ActiveFilterChip } from "./active-filters";

import { ActiveFilters } from "./active-filters";

const filters = messages.common.filters;
const LONG_LABEL =
  "Видавництво Старого Лева, Видавництво Анетти Антоненко та Видавничий дім «Абабагаламага»";
const GENRE_LABELS = ["Фентезі", "Детектив", "Класика"];
const SEARCH_LABEL = "Пошук книг";

function chipsWithSpies() {
  const chips: ActiveFilterChip[] = [
    { key: "genre", label: "Фентезі", onRemove: vi.fn() },
    { accessibleLabel: "Оцінка від 4", key: "rating", label: "★ 4+", onRemove: vi.fn() },
    { key: "tag", label: "класика", onRemove: vi.fn(), tagColor: "sage" },
  ];
  return chips;
}

function removeName(label: string) {
  return filters.removeFilter.replace("{label}", label);
}

function SearchScopedFilters({ initialLabels }: { initialLabels: string[] }) {
  const [labels, setLabels] = useState(initialLabels);
  const searchRef = useRef<HTMLInputElement>(null);

  return (
    <div>
      <input aria-label={SEARCH_LABEL} ref={searchRef} />
      <ActiveFilters
        chips={labels.map((label) => ({
          key: label,
          label,
          onRemove: () => setLabels((current) => current.filter((item) => item !== label)),
        }))}
        focusFallbackRef={searchRef}
        onClearAll={() => setLabels([])}
      />
    </div>
  );
}

function ToolbarWithFilters({ initialLabels }: { initialLabels: string[] }) {
  const [labels, setLabels] = useState(initialLabels);

  return (
    <div>
      <FilterTrigger activeCount={labels.length} />
      <ActiveFilters
        chips={labels.map((label) => ({
          key: label,
          label,
          onRemove: () => setLabels((current) => current.filter((item) => item !== label)),
        }))}
        onClearAll={() => setLabels([])}
      />
    </div>
  );
}

describe("ActiveFilters", () => {
  it("offers one remove button per chip, named by the accessible label when given", () => {
    renderWithProviders(<ActiveFilters chips={chipsWithSpies()} onClearAll={vi.fn()} />);

    const group = screen.getByRole("group", { name: filters.activeLabel });

    expect(
      within(group).getAllByRole("button", { name: new RegExp(`^${removeName("")}`) }),
    ).toHaveLength(3);
    for (const label of ["Фентезі", "Оцінка від 4", "класика"]) {
      expect(within(group).getByRole("button", { name: removeName(label) })).toBeInTheDocument();
    }
  });

  it("removes only the chip whose button is clicked", async () => {
    const chips = chipsWithSpies();
    const onClearAll = vi.fn();
    renderWithProviders(<ActiveFilters chips={chips} onClearAll={onClearAll} />);

    await userEvent.click(screen.getByRole("button", { name: removeName("Оцінка від 4") }));

    expect(chips.map((chip) => vi.mocked(chip.onRemove).mock.calls.length)).toEqual([0, 1, 0]);
    expect(onClearAll).not.toHaveBeenCalled();
  });

  it("removes a colored tag chip through its own button", async () => {
    const chips = chipsWithSpies();
    renderWithProviders(<ActiveFilters chips={chips} onClearAll={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: removeName("класика") }));

    expect(chips.map((chip) => vi.mocked(chip.onRemove).mock.calls.length)).toEqual([0, 0, 1]);
  });

  it("clears every filter from the clear-all button", async () => {
    const chips = chipsWithSpies();
    const onClearAll = vi.fn();
    renderWithProviders(<ActiveFilters chips={chips} onClearAll={onClearAll} />);

    await userEvent.click(screen.getByRole("button", { name: filters.clearAll }));

    expect(onClearAll).toHaveBeenCalledTimes(1);
    expect(chips.map((chip) => vi.mocked(chip.onRemove).mock.calls.length)).toEqual([0, 0, 0]);
  });

  it("renders nothing without chips", () => {
    const { container } = renderWithProviders(<ActiveFilters chips={[]} onClearAll={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button", { name: filters.clearAll })).not.toBeInTheDocument();
  });

  it("keeps a long label whole and its remove button in place", () => {
    renderWithProviders(
      <ActiveFilters
        chips={[{ key: "publisher", label: LONG_LABEL, onRemove: vi.fn() }]}
        onClearAll={vi.fn()}
      />,
    );

    expect(screen.getByText(LONG_LABEL)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: removeName(LONG_LABEL) })).toBeInTheDocument();
  });
});

describe("ActiveFilters focus after removal", () => {
  it("moves focus to the remove button that took the place of a removed middle chip", async () => {
    renderWithProviders(<ToolbarWithFilters initialLabels={GENRE_LABELS} />);

    await userEvent.click(screen.getByRole("button", { name: removeName("Детектив") }));

    expect(screen.getByRole("button", { name: removeName("Класика") })).toHaveFocus();
  });

  it("moves focus to the previous remove button after removing the last chip in the row", async () => {
    renderWithProviders(<ToolbarWithFilters initialLabels={GENRE_LABELS} />);

    await userEvent.click(screen.getByRole("button", { name: removeName("Класика") }));

    expect(screen.getByRole("button", { name: removeName("Детектив") })).toHaveFocus();
  });

  it("moves focus to the filter trigger after removing the only chip", async () => {
    renderWithProviders(<ToolbarWithFilters initialLabels={["Фентезі"]} />);

    await userEvent.click(screen.getByRole("button", { name: removeName("Фентезі") }));

    expect(screen.getByRole("button", { name: filters.trigger })).toHaveFocus();
  });

  it("moves focus to the filter trigger after clearing every filter", async () => {
    renderWithProviders(<ToolbarWithFilters initialLabels={GENRE_LABELS} />);

    await userEvent.click(screen.getByRole("button", { name: filters.clearAll }));

    expect(screen.getByRole("button", { name: filters.trigger })).toHaveFocus();
  });

  it("moves focus to the filter trigger of its own toolbar, not the first one on the page", async () => {
    renderWithProviders(
      <>
        <section aria-label="Книги">
          <ToolbarWithFilters initialLabels={["Фентезі"]} />
        </section>
        <section aria-label="Серії">
          <ToolbarWithFilters initialLabels={["Детектив"]} />
        </section>
      </>,
    );

    await userEvent.click(screen.getByRole("button", { name: removeName("Детектив") }));

    const seriesToolbar = within(screen.getByRole("region", { name: "Серії" }));
    expect(seriesToolbar.getByRole("button", { name: filters.trigger })).toHaveFocus();
  });

  it("drops the clear-all together with the last chip", async () => {
    renderWithProviders(<ToolbarWithFilters initialLabels={["Фентезі"]} />);

    await userEvent.click(screen.getByRole("button", { name: removeName("Фентезі") }));

    expect(screen.queryByRole("button", { name: filters.clearAll })).not.toBeInTheDocument();
  });
});

describe("ActiveFilters focus fallback without a filter trigger", () => {
  it("moves focus to the given fallback after removing the only chip", async () => {
    renderWithProviders(<SearchScopedFilters initialLabels={["Фентезі"]} />);

    await userEvent.click(screen.getByRole("button", { name: removeName("Фентезі") }));

    expect(screen.getByRole("textbox", { name: SEARCH_LABEL })).toHaveFocus();
  });

  it("moves focus to the given fallback after clearing every filter", async () => {
    renderWithProviders(<SearchScopedFilters initialLabels={GENRE_LABELS} />);

    await userEvent.click(screen.getByRole("button", { name: filters.clearAll }));

    expect(screen.getByRole("textbox", { name: SEARCH_LABEL })).toHaveFocus();
  });
});
