import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { expect, fn, userEvent, waitFor } from "storybook/test";

import { EMPTY_SERIES_ADVANCED_FILTERS, SERIES_SORT_DEFAULT } from "../model/series-derive";
import { SeriesToolbar } from "./series-toolbar";

const meta = {
  args: {
    advancedFilters: EMPTY_SERIES_ADVANCED_FILTERS,
    filterChips: [],
    onAdvancedApply: fn(),
    onClearAll: fn(),
    onRememberAuthor: fn(),
    onSearchChange: fn(),
    onSearchClear: fn(),
    onSortChange: fn(),
    onViewChange: fn(),
    resolveAuthorName: () => undefined,
    results: {
      counts: { baseTotal: 8, filteredTotal: 8, loadedCount: 8 },
      hasCriteria: false,
      status: "ready",
    },
    search: "",
    searchInputRef: { current: null },
    searchResetKey: 0,
    sort: SERIES_SORT_DEFAULT,
    view: "grid",
  },
  component: SeriesToolbar,
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-4xl p-6">
        <Story />
      </div>
    ),
  ],
  parameters: { layout: "fullscreen" },
  tags: ["ai-generated"],
  title: "Series/SeriesToolbar",
} satisfies Meta<typeof SeriesToolbar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ args, canvas }) => {
    const search = canvas.getByLabelText("Пошук серій");
    await expect(search).toBeVisible();
    await expect(canvas.getByText("8 серій")).toBeVisible();
    await userEvent.type(search, "Відьмак");
    await waitFor(() => expect(args.onSearchChange).toHaveBeenCalledWith("Відьмак"));
    await expect(args.onSearchChange).toHaveBeenCalledTimes(1);
  },
};

export const WithActiveSearch: Story = {
  args: { search: "Відьмак" },
  play: async ({ args, canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Очистити пошук" }));
    await waitFor(() => expect(args.onSearchClear).toHaveBeenCalled());
  },
};

export const WithActiveFilters: Story = {
  args: {
    advancedFilters: { ...EMPTY_SERIES_ADVANCED_FILTERS, status: "completed" },
    filterChips: [{ key: "status:completed", label: "Статус: Завершена", onRemove: fn() }],
    results: {
      counts: { baseTotal: 48, filteredTotal: 2, loadedCount: 2 },
      hasCriteria: true,
      status: "ready",
    },
  },
  play: async ({ args, canvas }) => {
    await expect(canvas.getByText("Знайдено 2 серії")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Фільтри, 1 активний" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Скинути все" }));
    await expect(args.onClearAll).toHaveBeenCalledOnce();
  },
};
