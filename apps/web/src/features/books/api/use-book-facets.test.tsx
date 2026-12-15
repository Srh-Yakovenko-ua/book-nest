import type { BookFacetScope, BookFacetsView } from "@app/shared";

import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryClientWrapper } from "@/test-query-cache";
import { createTestQueryClient, waitFor } from "@/test-utils";

import type { LibraryPublisherContext } from "../model/library-query";

import { useBookFacets } from "./use-book-facets";

type FacetsProps = {
  context?: LibraryPublisherContext;
  scope: BookFacetScope;
  search: string;
};

const PUBLISHER = {
  first: "0b7e8f3a-5c2d-4e1f-9a6b-1c2d3e4f5a6b",
  second: "7d9c2e41-3b8a-4f6c-8e2d-5a1b9c0d7e3f",
};

const FIRST_RESPONSE: BookFacetsView = {
  authors: [{ count: 3, id: "author-sapkowski", name: "Анджей Сапковський" }],
  genres: [{ count: 3, key: "fantasy", name: "Фентезі" }],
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

function renderFacets(initialProps: FacetsProps) {
  return renderHook(
    ({ context, scope, search }: FacetsProps) => useBookFacets(scope, search, context),
    { initialProps, wrapper: queryClientWrapper(createTestQueryClient()) },
  );
}

function requestedParams(): Record<string, string>[] {
  return fetchMock.mock.calls.map(([input]) =>
    Object.fromEntries(new URL(String(input), "http://localhost").searchParams),
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementationOnce(() => json(FIRST_RESPONSE));
  fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useBookFacets while the next response is loading", () => {
  it("keeps showing the previous facets when only the search changes inside the scope", async () => {
    const { rerender, result } = renderFacets({ scope: "all", search: "" });
    await waitFor(() => expect(result.current.data).toEqual(FIRST_RESPONSE));

    rerender({ scope: "all", search: "dune" });

    await waitFor(() =>
      expect(requestedParams()).toEqual([{ scope: "all" }, { q: "dune", scope: "all" }]),
    );
    expect(result.current.data).toEqual(FIRST_RESPONSE);
    expect(result.current.isPlaceholderData).toBe(true);
  });

  it("shows no facets of the previous scope after the scope changes", async () => {
    const { rerender, result } = renderFacets({ scope: "all", search: "" });
    await waitFor(() => expect(result.current.data).toEqual(FIRST_RESPONSE));

    rerender({ scope: "my", search: "" });

    await waitFor(() => expect(requestedParams()).toEqual([{ scope: "all" }, { scope: "my" }]));
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPending).toBe(true);
  });

  it("shows no facets of the previous publisher after the publisher changes", async () => {
    const { rerender, result } = renderFacets({
      context: { publisherId: PUBLISHER.first },
      scope: "all",
      search: "",
    });
    await waitFor(() => expect(result.current.data).toEqual(FIRST_RESPONSE));

    rerender({ context: { publisherId: PUBLISHER.second }, scope: "all", search: "" });

    await waitFor(() =>
      expect(requestedParams()).toEqual([
        { publisher: PUBLISHER.first, scope: "all" },
        { publisher: PUBLISHER.second, scope: "all" },
      ]),
    );
    expect(result.current.data).toBeUndefined();
    expect(result.current.isPending).toBe(true);
  });
});
