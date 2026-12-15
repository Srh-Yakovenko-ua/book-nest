import type { BookFacetsView } from "@app/shared";

import { renderHook } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryClientWrapper } from "@/test-query-cache";
import { createTestQueryClient, waitFor } from "@/test-utils";

import { useBookFilterFacets } from "./use-book-filter-facets";

const AUTHOR = {
  pratchett: { count: 2, id: "author-pratchett", name: "Террі Пратчетт" },
  sapkowski: { count: 3, id: "author-sapkowski", name: "Анджей Сапковський" },
} as const;

const AUTHOR_SEARCH = "пра";

const SCOPE_RESPONSE: BookFacetsView = {
  authors: [AUTHOR.sapkowski, AUTHOR.pratchett],
  genres: [],
};

const SEARCH_RESPONSE: BookFacetsView = {
  authors: [AUTHOR.pratchett],
  genres: [],
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function json(body: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    }),
  );
}

function requestedParams(): Record<string, string>[] {
  return fetchMock.mock.calls.map(([input]) =>
    Object.fromEntries(new URL(String(input), "http://localhost").searchParams),
  );
}

async function searchedForPratchett() {
  const { result } = renderHook(() => useBookFilterFacets("all"), {
    wrapper: queryClientWrapper(createTestQueryClient()),
  });
  await waitFor(() => expect(result.current.authorOptions).toHaveLength(2));

  act(() => {
    result.current.searchAuthors(AUTHOR_SEARCH);
  });

  await waitFor(() =>
    expect(result.current.authorOptions.map((option) => option.value)).toEqual([
      AUTHOR.pratchett.id,
    ]),
  );
  return result;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname !== "/api/books/facets") {
      return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
    }
    const search = url.searchParams.get("q");
    if (search === null) return json(SCOPE_RESPONSE);
    if (search === AUTHOR_SEARCH) return json(SEARCH_RESPONSE);
    return Promise.reject(new Error(`unexpected author search: ${search}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useBookFilterFacets author search", () => {
  it("lists only the authors the search response returns", async () => {
    const result = await searchedForPratchett();

    expect(result.current.authorOptions).toEqual([
      { count: 2, label: "Террі Пратчетт", value: AUTHOR.pratchett.id },
    ]);
  });

  it("keeps the scope-wide name of an author the search response left out", async () => {
    const result = await searchedForPratchett();

    expect(result.current.authorName(AUTHOR.sapkowski.id)).toBe("Анджей Сапковський");
  });

  it("loads the scope-wide names and the author search with two requests in total", async () => {
    await searchedForPratchett();

    expect(requestedParams()).toEqual([{ scope: "all" }, { q: AUTHOR_SEARCH, scope: "all" }]);
  });
});
