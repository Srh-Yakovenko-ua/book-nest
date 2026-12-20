import { CHARACTER_FACT_ERROR_CODES } from "@app/shared";
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryClientWrapper, stalledQuery } from "@/test-query-cache";

import { makeCharacterFact } from "../model/characters.fixtures";
import { characterKeys } from "./character-keys";
import { useCreateCharacterFact } from "./use-create-character-fact";
import { useDeleteCharacterFact } from "./use-delete-character-fact";
import { useUpdateCharacterFact } from "./use-update-character-fact";

const BOOK_ID = "book-1";
const OTHER_BOOK_ID = "book-2";
const CHARACTER_ID = "char-1";
const OTHER_CHARACTER_ID = "char-2";

const SCOPE = { bookId: BOOK_ID, characterId: CHARACTER_ID } as const;

const SEEDED_KEYS = {
  aggregate: characterKeys.factsAggregate(CHARACTER_ID, { bookId: null, q: "" }),
  bookAggregate: characterKeys.factsAggregate(CHARACTER_ID, { bookId: OTHER_BOOK_ID, q: "меч" }),
  details: characterKeys.details(CHARACTER_ID, { contextBookId: BOOK_ID }),
  exploreSummary: characterKeys.exploreSummary(CHARACTER_ID),
  facts: characterKeys.factsAggregate(CHARACTER_ID, { bookId: BOOK_ID, q: "" }),
  otherBookFacts: characterKeys.factsAggregate(CHARACTER_ID, { bookId: OTHER_BOOK_ID, q: "" }),
  otherBookTotal: characterKeys.factsTotal({ bookId: OTHER_BOOK_ID, characterId: CHARACTER_ID }),
  otherCharacterAggregate: characterKeys.factsAggregate(OTHER_CHARACTER_ID, {
    bookId: null,
    q: "",
  }),
  otherCharacterDetails: characterKeys.details(OTHER_CHARACTER_ID, { contextBookId: BOOK_ID }),
  otherCharacterExploreSummary: characterKeys.exploreSummary(OTHER_CHARACTER_ID),
  otherCharacterFacts: characterKeys.factsAggregate(OTHER_CHARACTER_ID, {
    bookId: BOOK_ID,
    q: "",
  }),
  otherCharacterPreview: characterKeys.deletionPreview(OTHER_CHARACTER_ID),
  otherCharacterTotal: characterKeys.factsTotal({ ...SCOPE, characterId: OTHER_CHARACTER_ID }),
  preview: characterKeys.deletionPreview(CHARACTER_ID),
  searchedFacts: characterKeys.factsAggregate(CHARACTER_ID, { bookId: BOOK_ID, q: "меч" }),
  total: characterKeys.factsTotal(SCOPE),
} as const;

const EXPECTED = {
  factsAndDetailsRefreshed: {
    aggregate: true,
    bookAggregate: true,
    details: true,
    exploreSummary: true,
    facts: true,
    otherBookFacts: true,
    otherBookTotal: true,
    otherCharacterAggregate: false,
    otherCharacterDetails: false,
    otherCharacterExploreSummary: false,
    otherCharacterFacts: false,
    otherCharacterPreview: false,
    otherCharacterTotal: false,
    preview: true,
    searchedFacts: true,
    total: true,
  },
  factsRefreshed: {
    aggregate: true,
    bookAggregate: true,
    details: false,
    exploreSummary: true,
    facts: true,
    otherBookFacts: true,
    otherBookTotal: true,
    otherCharacterAggregate: false,
    otherCharacterDetails: false,
    otherCharacterExploreSummary: false,
    otherCharacterFacts: false,
    otherCharacterPreview: false,
    otherCharacterTotal: false,
    preview: true,
    searchedFacts: true,
    total: true,
  },
  nothingRefreshed: {
    aggregate: false,
    bookAggregate: false,
    details: false,
    exploreSummary: false,
    facts: false,
    otherBookFacts: false,
    otherBookTotal: false,
    otherCharacterAggregate: false,
    otherCharacterDetails: false,
    otherCharacterExploreSummary: false,
    otherCharacterFacts: false,
    otherCharacterPreview: false,
    otherCharacterTotal: false,
    preview: false,
    searchedFacts: false,
    total: false,
  },
} as const;

const NEW_FACT_INPUT = { chapter: null, page: 12, text: "Має кобилу Плотву.", title: "Плотва" };

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("character fact mutations refresh every facts view of that character", () => {
  it("refreshes every book and aggregate facts list of that character after a fact is created", async () => {
    replyWith(201, makeCharacterFact());
    const client = seededClient();
    const { result } = renderHook(() => useCreateCharacterFact(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ ...SCOPE, input: NEW_FACT_INPUT }));

    expect(invalidation(client)).toEqual(EXPECTED.factsRefreshed);
  });

  it("refreshes every book and aggregate facts list of that character after a fact is updated", async () => {
    replyWith(200, makeCharacterFact({ title: "Плотва" }));
    const client = seededClient();
    const { result } = renderHook(() => useUpdateCharacterFact(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({ ...SCOPE, factId: "fact-1", input: { title: "Плотва" } }),
    );

    expect(invalidation(client)).toEqual(EXPECTED.factsRefreshed);
  });

  it("refreshes every book and aggregate facts list of that character after a fact is deleted", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
    const client = seededClient();
    const { result } = renderHook(() => useDeleteCharacterFact(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ ...SCOPE, factId: "fact-1" }));

    expect(invalidation(client)).toEqual(EXPECTED.factsRefreshed);
  });

  it("finishes the save while the explore summary is still reloading", async () => {
    replyWith(201, makeCharacterFact());
    const client = seededClient();
    const summary = stalledQuery(client, SEEDED_KEYS.exploreSummary);
    const { result } = renderHook(() => useCreateCharacterFact(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ ...SCOPE, input: NEW_FACT_INPUT }));

    expect(summary.queryFn).toHaveBeenCalledOnce();
    expect(client.getQueryState(SEEDED_KEYS.exploreSummary)?.fetchStatus).toBe("fetching");
    summary.unsubscribe();
  });
});

describe("character fact mutations that find their target gone", () => {
  it("also refreshes the character details when a create finds the character gone", async () => {
    replyWith(404, { message: "Character is not in this book" });
    const client = seededClient();
    const { result } = renderHook(() => useCreateCharacterFact(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      expect(result.current.mutateAsync({ ...SCOPE, input: NEW_FACT_INPUT })).rejects.toThrow(),
    );

    expect(invalidation(client)).toEqual(EXPECTED.factsAndDetailsRefreshed);
  });

  it("also refreshes the character details when an update finds the fact gone", async () => {
    replyWith(404, { code: CHARACTER_FACT_ERROR_CODES.notFound, message: "Fact not found" });
    const client = seededClient();
    const { result } = renderHook(() => useUpdateCharacterFact(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      expect(
        result.current.mutateAsync({ ...SCOPE, factId: "fact-1", input: { title: "Плотва" } }),
      ).rejects.toThrow(),
    );

    expect(invalidation(client)).toEqual(EXPECTED.factsAndDetailsRefreshed);
  });

  it("also refreshes the character details when a delete finds the fact gone", async () => {
    replyWith(404, { code: CHARACTER_FACT_ERROR_CODES.notFound, message: "Fact not found" });
    const client = seededClient();
    const { result } = renderHook(() => useDeleteCharacterFact(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      expect(result.current.mutateAsync({ ...SCOPE, factId: "fact-1" })).rejects.toThrow(),
    );

    expect(invalidation(client)).toEqual(EXPECTED.factsAndDetailsRefreshed);
  });
});

describe("character fact deletes that fail for another reason", () => {
  it("refreshes nothing when the server definitely rejects the delete", async () => {
    replyWith(409, { message: "conflict" });
    const client = seededClient();
    const { result } = renderHook(() => useDeleteCharacterFact(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      expect(result.current.mutateAsync({ ...SCOPE, factId: "fact-1" })).rejects.toThrow(),
    );

    expect(invalidation(client)).toEqual(EXPECTED.nothingRefreshed);
  });

  it("refreshes the facts of that character when a server error leaves the delete unknown", async () => {
    replyWith(500, { message: "boom" });
    const client = seededClient();
    const { result } = renderHook(() => useDeleteCharacterFact(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      expect(result.current.mutateAsync({ ...SCOPE, factId: "fact-1" })).rejects.toThrow(),
    );

    expect(invalidation(client)).toEqual(EXPECTED.factsRefreshed);
  });
});

function invalidation(client: QueryClient): Record<keyof typeof SEEDED_KEYS, boolean> {
  return {
    aggregate: isInvalidated(client, SEEDED_KEYS.aggregate),
    bookAggregate: isInvalidated(client, SEEDED_KEYS.bookAggregate),
    details: isInvalidated(client, SEEDED_KEYS.details),
    exploreSummary: isInvalidated(client, SEEDED_KEYS.exploreSummary),
    facts: isInvalidated(client, SEEDED_KEYS.facts),
    otherBookFacts: isInvalidated(client, SEEDED_KEYS.otherBookFacts),
    otherBookTotal: isInvalidated(client, SEEDED_KEYS.otherBookTotal),
    otherCharacterAggregate: isInvalidated(client, SEEDED_KEYS.otherCharacterAggregate),
    otherCharacterDetails: isInvalidated(client, SEEDED_KEYS.otherCharacterDetails),
    otherCharacterExploreSummary: isInvalidated(client, SEEDED_KEYS.otherCharacterExploreSummary),
    otherCharacterFacts: isInvalidated(client, SEEDED_KEYS.otherCharacterFacts),
    otherCharacterPreview: isInvalidated(client, SEEDED_KEYS.otherCharacterPreview),
    otherCharacterTotal: isInvalidated(client, SEEDED_KEYS.otherCharacterTotal),
    preview: isInvalidated(client, SEEDED_KEYS.preview),
    searchedFacts: isInvalidated(client, SEEDED_KEYS.searchedFacts),
    total: isInvalidated(client, SEEDED_KEYS.total),
  };
}

function isInvalidated(client: QueryClient, queryKey: readonly unknown[]): boolean {
  return client.getQueryState(queryKey)?.isInvalidated ?? false;
}

function replyWith(status: number, body: unknown) {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        headers: { "Content-Type": "application/json" },
        status,
      }),
    ),
  );
}

function seededClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  for (const key of Object.values(SEEDED_KEYS)) client.setQueryData(key, {});
  return client;
}
