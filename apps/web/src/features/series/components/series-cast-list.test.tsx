import "@testing-library/jest-dom/vitest";

import type { ComponentProps } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  makeCharacterPage,
  makeRosterCharacter,
  RELATIONSHIP_FIXTURE,
} from "@/features/character-relationships/model/relationships.fixtures";
import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
} from "@/test-utils";

import { seriesKeys } from "../api/series-keys";
import { SeriesCastList } from "./series-cast-list";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

const { geralt: GERALT } = RELATIONSHIP_FIXTURE;

const SERIES_ID = "5e5e5e5e-0000-4000-8000-000000000005";

const CONTEXT_BOOK_ID = RELATIONSHIP_FIXTURE.book.id;

const LAST_PART_BOOK_ID = "5e5e5e5e-0000-4000-8000-0000000000aa";

const CAST_PATH = `/api/series/${SERIES_ID}/characters`;

const LOADING_MORE = messages.common.loadingMore;

const castCopy = messages.series.details.characters.cast;

const FIRST_OF_TWO_PAGES = {
  ...makeCharacterPage([makeRosterCharacter(GERALT)]),
  pagesCount: 2,
  pageSize: 1,
  totalCount: 2,
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

const viewport = mockIntersectionObserver();

let castPage: unknown;
let castStatus = 200;
let isHoldingCast = false;

function castRequests(): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === CAST_PATH);
}

async function emptyCastSnapshot(contextBookId: string) {
  const view = renderCastList("", contextBookId);
  await screen.findByText(castCopy.empty.title);
  const snapshot = {
    actions: screen.queryAllByRole("button").length,
    hasSearch: screen.queryByRole("textbox", { name: castCopy.searchLabel }) !== null,
    text: view.container.textContent,
  };
  view.unmount();
  return snapshot;
}

function renderCastList(searchParams = "", contextBookId: string = CONTEXT_BOOK_ID) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <SeriesCastList contextBookId={contextBookId} seriesId={SERIES_ID} />
    </NuqsTestingAdapter>,
  );
}

function searchedNames() {
  return castRequests().map((url) => url.searchParams.get("q"));
}

beforeEach(() => {
  castPage = FIRST_OF_TWO_PAGES;
  castStatus = 200;
  isHoldingCast = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = String(init?.method ?? "GET").toUpperCase();
    if (method !== "GET" || url.pathname !== CAST_PATH) {
      return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
    }
    if (isHoldingCast) return new Promise<Response>(() => undefined);
    return Promise.resolve(
      new Response(JSON.stringify(castStatus === 200 ? castPage : { message: "boom" }), {
        headers: { "Content-Type": "application/json" },
        status: castStatus,
      }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("SeriesCastList load more", () => {
  it("shows no load-more spinner while the cast refreshes in the background", async () => {
    const { queryClient } = renderCastList();
    await screen.findByRole("heading", { name: GERALT.name });
    isHoldingCast = true;

    await act(async () => {
      void queryClient.invalidateQueries({ queryKey: seriesKeys.root });
    });
    await waitFor(() => expect(castRequests()).toHaveLength(2));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    expect(screen.getByRole("heading", { name: GERALT.name })).toBeInTheDocument();
    expect(screen.queryByText(LOADING_MORE)).not.toBeInTheDocument();
  });

  it("shows the load-more spinner while the next page loads", async () => {
    renderCastList();
    await screen.findByRole("heading", { name: GERALT.name });
    isHoldingCast = true;

    viewport.enterViewport();

    expect(await screen.findByText(LOADING_MORE)).toBeInTheDocument();
    expect(castRequests().at(-1)?.searchParams.get("pageNumber")).toBe("2");
  });
});

describe("SeriesCastList empty cast", () => {
  it("shows the empty-characters art when the series has no cast and no search", async () => {
    castPage = makeCharacterPage([]);
    renderCastList();

    expect(await screen.findByText(castCopy.empty.title)).toBeInTheDocument();
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining("empty-characters.png"),
    );
  });
});

describe("SeriesCastList reading scope", () => {
  it("shows the same neutral text whether later parts hide characters or the series has none", async () => {
    castPage = makeCharacterPage([]);
    const hiddenByReadingProgress = await emptyCastSnapshot(CONTEXT_BOOK_ID);
    const absentFromSeries = await emptyCastSnapshot(LAST_PART_BOOK_ID);

    expect(hiddenByReadingProgress).toEqual(absentFromSeries);
    expect(hiddenByReadingProgress).toEqual({
      actions: 0,
      hasSearch: false,
      text: expect.stringContaining(castCopy.empty.description),
    });
  });
});

describe("SeriesCastList states", () => {
  it("keeps the loaded cast and shows the refresh banner when a refetch fails", async () => {
    const { queryClient } = renderCastList();
    await screen.findByRole("heading", { name: GERALT.name });
    castStatus = 500;

    await act(() =>
      queryClient.invalidateQueries({ queryKey: seriesKeys.charactersScope(SERIES_ID) }),
    );

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: GERALT.name })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("SeriesCastList search", () => {
  it("searches the cast as of the selected book once the typing pauses", async () => {
    renderCastList();
    await screen.findByRole("heading", { name: GERALT.name });

    await userEvent.type(screen.getByRole("textbox", { name: castCopy.searchLabel }), "Гер");

    await waitFor(() => expect(searchedNames()).toEqual([null, "Гер"]));
    expect(castRequests().at(-1)?.searchParams.get("contextBookId")).toBe(CONTEXT_BOOK_ID);
  });

  it("keeps the search field when the search finds nobody", async () => {
    castPage = makeCharacterPage([]);
    renderCastList("?charactersSearch=Ноуман");

    expect(await screen.findByText(castCopy.noResults.title)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: castCopy.searchLabel })).toHaveValue("Ноуман");
  });
});
