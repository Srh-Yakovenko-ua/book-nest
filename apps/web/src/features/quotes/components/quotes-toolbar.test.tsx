import "@testing-library/jest-dom/vitest";

import type { Nullable } from "@app/shared";
import type { UrlUpdateEvent } from "nuqs/adapters/testing";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { QuotesResults } from "./quotes-toolbar";

import { useQuotesQuery } from "../model/use-quotes-query";
import { QuotesToolbar } from "./quotes-toolbar";

const SORT_COPY = messages.quotes.sort;

const VISIBLE_SORT_LABELS = [
  SORT_COPY.options.newest,
  SORT_COPY.options.oldest,
  SORT_COPY.options.book_title,
  SORT_COPY.options.book_author,
  SORT_COPY.options.page,
];

const SORT_LABEL = messages.common.collection.sort.label;

const MOBILE_SORT_TRIGGER = new RegExp(`^${SORT_LABEL}: `);

const READY_RESULTS: QuotesResults = {
  counts: { baseTotal: 13, filteredTotal: 13, loadedCount: 12 },
  status: "ready",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

function desktopSort(): HTMLElement {
  return screen.getByRole("combobox", { name: SORT_LABEL });
}

function mobileSort(): HTMLElement {
  return screen.getByRole("button", { name: MOBILE_SORT_TRIGGER });
}

async function openDesktopSort(): Promise<string[]> {
  await userEvent.click(desktopSort());
  const options = await screen.findAllByRole("option");
  return options.map((option) => option.textContent ?? "");
}

async function openMobileSheet(): Promise<HTMLElement> {
  await userEvent.click(mobileSort());
  return screen.findByRole("dialog");
}

function renderToolbar(searchParams = "") {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 }),
          {
            headers: { "Content-Type": "application/json" },
            status: 200,
          },
        ),
      ),
    ),
  );

  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>();

  renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
      <ToolbarWithUrlState />
    </NuqsTestingAdapter>,
  );

  return { sortInUrl: () => onUrlUpdate.mock.lastCall?.[0].searchParams.get("sort") };
}

function ToolbarWithUrlState() {
  const query = useQuotesQuery();
  const focusFallbackRef = useRef<Nullable<HTMLElement>>(null);
  const searchInputRef = useRef<Nullable<HTMLInputElement>>(null);

  return (
    <QuotesToolbar
      chips={[]}
      facets={{
        counts: undefined,
        current: false,
        data: undefined,
        onRetry: vi.fn(),
        pending: false,
        status: "success",
      }}
      focusFallbackRef={focusFallbackRef}
      onClearAll={vi.fn()}
      query={query}
      results={READY_RESULTS}
      searchInputRef={searchInputRef}
      searchResetKey={0}
    />
  );
}

describe("QuotesToolbar desktop sorting", () => {
  it("offers the five descriptive orders and nothing else", async () => {
    renderToolbar();

    expect(await openDesktopSort()).toEqual(VISIBLE_SORT_LABELS);
  });

  it("leaves favorites and spoilers to the filter chips", async () => {
    renderToolbar();

    expect(screen.getByRole("radio", { name: "Улюблені" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Без спойлерів" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Зі спойлерами" })).toBeInTheDocument();

    const options = await openDesktopSort();

    expect(options).not.toContain("Спочатку улюблені");
    expect(options).not.toContain("Спочатку без спойлерів");
    expect(options).not.toContain("Спочатку зі спойлерами");
  });

  it("spells out the criterion and the direction on the trigger", () => {
    renderToolbar("?sort=book_author");

    expect(desktopSort()).toHaveTextContent("За автором: А–Я");
  });

  it("asks for the picked order", async () => {
    const { sortInUrl } = renderToolbar();

    await userEvent.click(desktopSort());
    await userEvent.click(await screen.findByRole("option", { name: "За сторінкою: від меншої" }));

    await waitFor(() => expect(sortInUrl()).toBe("page"));
  });
});

describe("QuotesToolbar mobile sorting", () => {
  it("shortens the order down to a directional chip on the trigger", () => {
    renderToolbar("?sort=book_title");

    expect(mobileSort()).toHaveTextContent("Книга А–Я");
  });

  it.each([
    { expected: SORT_COPY.mobile.trigger.newest, search: "" },
    { expected: SORT_COPY.mobile.trigger.oldest, search: "?sort=oldest" },
    { expected: SORT_COPY.mobile.trigger.book_title, search: "?sort=book_title" },
    { expected: SORT_COPY.mobile.trigger.book_author, search: "?sort=book_author" },
    { expected: SORT_COPY.mobile.trigger.page, search: "?sort=page" },
  ])("names the sort and its direction on the trigger for $search", ({ expected, search }) => {
    renderToolbar(search);

    expect(mobileSort()).toHaveAccessibleName(`${SORT_LABEL}: ${expected}`);
    expect(mobileSort()).toHaveTextContent(expected);
  });

  it("groups the orders by criterion inside the drawer", async () => {
    renderToolbar();

    const sheet = await openMobileSheet();
    const groups = SORT_COPY.mobile.groups;

    expect(within(sheet).getByRole("group", { name: groups.added })).toBeInTheDocument();
    expect(within(sheet).getByRole("group", { name: groups.book })).toBeInTheDocument();
    expect(within(sheet).getByRole("group", { name: groups.page })).toBeInTheDocument();
    expect(within(sheet).getAllByRole("radio")).toHaveLength(5);
    expect(within(sheet).getByText("Спочатку нові")).toBeInTheDocument();
    expect(within(sheet).getByText("Спочатку старі")).toBeInTheDocument();
    expect(within(sheet).getByText("Назва: А–Я")).toBeInTheDocument();
    expect(within(sheet).getByText("Автор: А–Я")).toBeInTheDocument();
    expect(within(sheet).getByText("Від меншої")).toBeInTheDocument();
  });

  it("leaves favorites and spoilers out of the drawer", async () => {
    renderToolbar();

    const sheet = await openMobileSheet();

    expect(within(sheet).queryByText("Спочатку улюблені")).not.toBeInTheDocument();
    expect(within(sheet).queryByText("Спочатку без спойлерів")).not.toBeInTheDocument();
    expect(within(sheet).queryByText("Спочатку зі спойлерами")).not.toBeInTheDocument();
  });

  it("asks for the picked order and closes the drawer", async () => {
    const { sortInUrl } = renderToolbar();

    const sheet = await openMobileSheet();
    await userEvent.click(within(sheet).getByText("Автор: А–Я"));

    await waitFor(() => expect(sortInUrl()).toBe("book_author"));
    await waitFor(() => expect(sheet).toHaveAttribute("data-state", "closed"));
  });
});

describe("QuotesToolbar legacy sorting from an old link", () => {
  it("keeps naming the order the link asked for", async () => {
    renderToolbar("?sort=favorites_first");

    expect(desktopSort()).toHaveTextContent("Спочатку улюблені");
    expect(await openDesktopSort()).toEqual([...VISIBLE_SORT_LABELS, "Спочатку улюблені"]);
  });

  it("keeps the drawer showing which order is on", async () => {
    renderToolbar("?sort=no_spoiler_first");

    expect(mobileSort()).toHaveTextContent(SORT_COPY.mobile.trigger.no_spoiler_first);

    const sheet = await openMobileSheet();

    expect(
      within(sheet).getByRole("group", { name: SORT_COPY.mobile.groups.legacy }),
    ).toBeInTheDocument();
    expect(within(sheet).getByRole("radio", { checked: true })).toBeInTheDocument();
    expect(within(sheet).getByText("Спочатку без спойлерів")).toBeInTheDocument();
  });

  it("drops the legacy order once another one is picked", async () => {
    const { sortInUrl } = renderToolbar("?sort=with_spoiler_first");

    await userEvent.click(desktopSort());
    await userEvent.click(
      await screen.findByRole("option", { name: "За датою додавання: спочатку старі" }),
    );

    await waitFor(() => expect(sortInUrl()).toBe("oldest"));
  });
});

describe("QuotesToolbar search", () => {
  it("caps the quote search at 100 characters", () => {
    renderToolbar();

    expect(
      screen.getByRole("textbox", { name: messages.quotes.toolbar.searchLabel }),
    ).toHaveAttribute("maxlength", "100");
  });
});
