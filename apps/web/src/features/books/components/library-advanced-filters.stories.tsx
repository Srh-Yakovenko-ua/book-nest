import type { Meta, StoryObj } from "@storybook/nextjs-vite";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { expect, userEvent, waitFor, within } from "storybook/test";

import messages from "@/messages/uk.json";

import type { LibraryQueryState } from "../model/library-query";

import { useLibraryQuery } from "../model/use-library-query";
import { LibraryAdvancedFilters } from "./library-advanced-filters";

const FILTER_COPY = messages.common.filters;
const translateFilters = createTranslator({
  locale: "uk",
  messages,
  namespace: "common.filters",
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

globalThis.fetch = ((input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes("/genres")) return Promise.resolve(jsonResponse(200, []));
  return Promise.resolve(
    jsonResponse(200, { items: [], page: 1, pagesCount: 1, pageSize: 20, totalCount: 0 }),
  );
}) as typeof fetch;

function Harness() {
  const library = useLibraryQuery("all");
  return (
    <LibraryAdvancedFilters
      onRememberEntity={() => {}}
      resolveEntityName={() => undefined}
      scope="all"
      setState={library.setState}
      state={library.state}
    />
  );
}

function renderWithParams(searchParams?: string) {
  return (
    <NuqsTestingAdapter searchParams={searchParams}>
      <Harness />
    </NuqsTestingAdapter>
  );
}

let urlUpdates: URLSearchParams[] = [];

function renderWithUpdates(searchParams?: string) {
  urlUpdates = [];
  return (
    <NuqsTestingAdapter
      onUrlUpdate={(event) => urlUpdates.push(event.searchParams)}
      searchParams={searchParams}
    >
      <Harness />
    </NuqsTestingAdapter>
  );
}

const DEFAULT_STATE: LibraryQueryState = {
  ageCategory: [],
  author: [],
  bookType: null,
  format: [],
  genre: [],
  hasCover: null,
  hasRating: null,
  isFavorite: null,
  language: [],
  owner: [],
  pagesMax: null,
  pagesMin: null,
  publisher: [],
  publisherPresence: "all",
  q: "",
  ratingMax: null,
  ratingMin: null,
  sort: "created_desc",
  status: [],
  tag: [],
  view: "grid",
  yearMax: null,
  yearMin: null,
};

const meta = {
  args: {
    onRememberEntity: () => {},
    resolveEntityName: () => undefined,
    scope: "all",
    setState: async () => new URLSearchParams(),
    state: DEFAULT_STATE,
  },
  component: LibraryAdvancedFilters,
  tags: ["ai-generated"],
  title: "Books/LibraryAdvancedFilters",
} satisfies Meta<typeof LibraryAdvancedFilters>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Фільтри/ }));
    const surface = within(document.body);
    await waitFor(() => expect(surface.getByText("Статус читання")).toBeVisible());
    await expect(surface.getByText("Формат книги")).toBeVisible();
    await expect(surface.getByText("Рік видання")).toBeVisible();
  },
  render: () => renderWithParams(),
};

export const WithActiveFilters: Story = {
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole("button", {
      name: translateFilters("triggerCount", { count: 1 }),
    });
    await expect(trigger).toBeVisible();
    await userEvent.click(trigger);
    const surface = within(document.body);
    await waitFor(() =>
      expect(surface.getByRole("button", { name: "Завершено" })).toHaveAttribute(
        "data-state",
        "on",
      ),
    );
    await expect(surface.getByRole("button", { name: "Паперова" })).toHaveAttribute(
      "data-state",
      "on",
    );
  },
  render: () => renderWithParams("?status=finished&format=paper"),
};

export const InvertedYearRange: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Фільтри/ }));
    const surface = within(document.body);
    await waitFor(() => expect(surface.getByText(FILTER_COPY.rangeError)).toBeVisible());
    await expect(surface.getByRole("button", { name: FILTER_COPY.apply })).toBeDisabled();
  },
  render: () => renderWithParams("?yearMin=1990&yearMax=199"),
};

export const ClearInsideSheet: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Фільтри/ }));
    const surface = within(document.body);
    await waitFor(() =>
      expect(surface.getByRole("button", { name: "Завершено" })).toHaveAttribute(
        "data-state",
        "on",
      ),
    );
    await userEvent.click(surface.getByRole("button", { name: FILTER_COPY.reset }));
    await waitFor(() =>
      expect(surface.getByRole("button", { name: "Завершено" })).toHaveAttribute(
        "data-state",
        "off",
      ),
    );
    expect(urlUpdates).toHaveLength(0);
  },
  render: () => renderWithUpdates("?status=finished"),
};

export const DefersUntilApply: Story = {
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Фільтри/ }));
    const surface = within(document.body);
    await waitFor(() => expect(surface.getByText("Статус читання")).toBeVisible());

    await userEvent.click(surface.getByRole("button", { name: "Завершено" }));
    await expect(surface.getByRole("button", { name: "Завершено" })).toHaveAttribute(
      "data-state",
      "on",
    );
    expect(urlUpdates).toHaveLength(0);

    const apply = surface.getByRole("button", { name: FILTER_COPY.apply });
    await userEvent.click(apply);

    await waitFor(() => expect(urlUpdates).toHaveLength(1));
    expect(urlUpdates[0]?.get("status")).toBe("finished");
    await waitFor(() => expect(surface.queryByText("Статус читання")).toBeNull());
  },
  render: () => renderWithUpdates(),
};
