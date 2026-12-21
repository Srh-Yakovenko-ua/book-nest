import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { SquareCheckBig } from "lucide-react";
import { useState } from "react";
import { expect } from "storybook/test";

import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { FilterTrigger } from "@/components/filters/filter-trigger";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";

import { type ActiveFilterChip, ActiveFilters } from "./active-filters";
import { type CollectionResultsLabels, CollectionResultsStatus } from "./collection-results-status";
import { CollectionToolbar } from "./collection-toolbar";
import { CollectionToolbarSkeleton } from "./collection-toolbar-skeleton";
import { type CollectionView, CollectionViewSwitch } from "./collection-view-switch";
import { QuickFiltersRow } from "./quick-filters-row";
import { type CollectionSortOption, ResponsiveSortControl } from "./responsive-sort-control";

type DemoSort = "created_desc" | "price_asc" | "title_asc" | "title_desc";

const STORY = {
  chipLabels: new Map([
    ["genre:fantasy", "Фентезі"],
    ["year:2020", "Рік: від 2020"],
  ]),
  quickFilters: [
    { count: 128, label: "Усі", value: "all" },
    { count: 12, label: "Читаю", value: "reading" },
    { count: 64, label: "Завершено", value: "finished" },
    { count: 40, label: "Хочу прочитати", value: "planned" },
    { count: 0, label: "Покинуто", value: "abandoned" },
    { count: 18, label: "Улюблені", value: "favorite" },
  ],
  resultLabels: {
    found: (count) => `Знайдено ${count} книг`,
    foundPartial: ({ loaded, total }) => `Показано ${loaded} з ${total} знайдених книг`,
    partial: ({ loaded, total }) => `Показано ${loaded} з ${total} книг`,
    total: (count) => `${count} книг`,
  } satisfies CollectionResultsLabels,
  searchLabel: "Пошук книг",
  sortOptions: [
    {
      groupKey: "date",
      groupLabel: "Дата додавання",
      label: "Дата додавання: спочатку нові",
      mobileLabel: "Спочатку нові",
      triggerLabel: "Додано: нові",
      value: "created_desc",
    },
    {
      groupKey: "title",
      groupLabel: "Назва",
      label: "Назва: А–Я",
      mobileLabel: "А–Я",
      triggerLabel: "Назва А–Я",
      value: "title_asc",
    },
    {
      groupKey: "title",
      groupLabel: "Назва",
      label: "Назва: Я–А",
      mobileLabel: "Я–А",
      triggerLabel: "Назва Я–А",
      value: "title_desc",
    },
    {
      disabledHint: "Оберіть одну валюту, щоб сортувати за ціною",
      groupKey: "price",
      groupLabel: "Ціна",
      label: "Ціна: спочатку дешевші",
      mobileLabel: "Спочатку дешевші",
      triggerLabel: "Ціна: дешевші",
      value: "price_asc",
    },
  ] satisfies readonly CollectionSortOption<DemoSort>[],
} as const;

function FullToolbarHarness() {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<DemoSort>("created_desc");
  const [quick, setQuick] = useState("all");
  const [view, setView] = useState<CollectionView>("grid");
  const [selecting, setSelecting] = useState(false);
  const [chipKeys, setChipKeys] = useState(["genre:fantasy", "year:2020"]);
  const chips: ActiveFilterChip[] = chipKeys.map((key) => ({
    key,
    label: STORY.chipLabels.get(key) ?? key,
    onRemove: () => setChipKeys((previous) => previous.filter((item) => item !== key)),
  }));
  const hasCriteria = query !== "" || quick !== "all" || chipKeys.length > 0;

  return (
    <CollectionToolbar
      actions={
        <Button
          aria-pressed={selecting}
          className="h-10 max-sm:size-11 max-sm:px-0"
          onClick={() => setSelecting((previous) => !previous)}
          variant={selecting ? "secondary" : "outline"}
        >
          <SquareCheckBig />
          <span className="max-sm:sr-only">Вибрати</span>
        </Button>
      }
      activeFilters={<ActiveFilters chips={chips} onClearAll={() => setChipKeys([])} />}
      filters={<FilterTrigger activeCount={chipKeys.length} />}
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            label="Швидкі фільтри"
            mode="single"
            onValueChange={setQuick}
            options={STORY.quickFilters}
            size="sm"
            value={quick}
          />
        </QuickFiltersRow>
      }
      results={
        <CollectionResultsStatus
          counts={{ baseTotal: 128, filteredTotal: hasCriteria ? 57 : 128, loadedCount: 24 }}
          hasCriteria={hasCriteria}
          labels={STORY.resultLabels}
          status="ready"
        />
      }
      search={
        <DebouncedSearchInput
          label={STORY.searchLabel}
          onClear={() => setQuery("")}
          onSearch={setQuery}
          placeholder="Назва, автор або ISBN"
          size="collection"
          value={query}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue="created_desc"
          onChange={setSort}
          options={STORY.sortOptions}
          value={sort}
        />
      }
      variant="full"
      view={<CollectionViewSwitch onChange={setView} value={view} />}
    />
  );
}

function RendersNothing() {
  return null;
}

const meta = {
  args: { variant: "full" },
  component: CollectionToolbar,
  tags: ["ai-generated"],
  title: "Patterns/CollectionToolbar",
} satisfies Meta<typeof CollectionToolbar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const AllSlots: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("textbox", { name: STORY.searchLabel })).toBeVisible();
    await expect(canvas.getByRole("combobox", { name: "Сортування" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Видалити фільтр: Фентезі" })).toBeVisible();
    await expect(canvas.getByText("Показано 24 з 57 знайдених книг")).toBeVisible();
  },
  render: () => <FullToolbarHarness />,
};

export const MissingSlots: Story = {
  args: {
    activeFilters: <ActiveFilters chips={[]} onClearAll={() => {}} />,
    filters: <RendersNothing />,
    search: (
      <DebouncedSearchInput
        label={STORY.searchLabel}
        onClear={() => {}}
        onSearch={() => {}}
        placeholder="Назва, автор або ISBN"
        size="collection"
        value=""
      />
    ),
    variant: "detail",
    view: <CollectionViewSwitch onChange={() => {}} value="list" />,
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole("textbox", { name: STORY.searchLabel })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Скинути все" })).toBeNull();
    const activeFiltersSlot = canvasElement.querySelector("[data-toolbar-slot=active-filters]");
    await expect(activeFiltersSlot).toBeEmptyDOMElement();
    await expect(activeFiltersSlot).not.toBeVisible();
  },
};

export const Loading: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("status")).toHaveLength(1);
    await expect(canvas.queryAllByRole("button")).toHaveLength(0);
    await expect(canvas.queryByRole("textbox")).toBeNull();
  },
  render: () => (
    <CollectionToolbarSkeleton
      actions={1}
      filters
      quickFilters={5}
      results
      search
      sort
      variant="full"
      view
    />
  ),
};

export const LoadingMatchesReady: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <CollectionToolbarSkeleton filters search sort variant="full" view />
      <CollectionToolbar
        filters={<FilterTrigger activeCount={0} />}
        search={
          <DebouncedSearchInput
            label={STORY.searchLabel}
            onClear={() => {}}
            onSearch={() => {}}
            placeholder="Назва, автор або ISBN"
            size="collection"
            value=""
          />
        }
        sort={
          <ResponsiveSortControl
            defaultValue="created_desc"
            onChange={() => {}}
            options={STORY.sortOptions}
            value="created_desc"
          />
        }
        variant="full"
        view={<CollectionViewSwitch onChange={() => {}} value="grid" />}
      />
    </div>
  ),
};
