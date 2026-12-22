import type { CreateCharacterRelationship } from "@app/shared";

import { QueryClient } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { characterKeys } from "@/features/characters/api/character-keys";
import { queryClientWrapper, stalledQuery } from "@/test-query-cache";

import { toRelationshipScopeKey } from "../model/relationship-scope";
import { makeEditableRelationship, RELATIONSHIP_FIXTURE } from "../model/relationships.fixtures";
import { relationshipKeys } from "./relationship-keys";
import { refreshRelationships } from "./relationship-mutation-effects";
import { useCreateRelationship } from "./use-create-relationship";
import { useUpdateRelationship } from "./use-update-relationship";

type CacheEntryState = "cleared" | "invalidated" | "untouched";

type SavedRelationshipRoute = { method: "PATCH" | "POST"; path: string; status: number };

const BOOK_ID = RELATIONSHIP_FIXTURE.book.id;

const SEEDED_KEYS = {
  bookSummary: characterKeys.bookSummary(BOOK_ID, { contextBookId: BOOK_ID }),
  customTypes: relationshipKeys.customTypes({ directionality: "directed", term: "побр" }),
  exploreSummary: characterKeys.exploreSummary(RELATIONSHIP_FIXTURE.geralt.id),
  list: relationshipKeys.list({
    criteria: { sort: "name_asc" },
    scopeKey: toRelationshipScopeKey({ bookId: BOOK_ID, kind: "book" }),
  }),
  relatedExploreSummary: characterKeys.exploreSummary(RELATIONSHIP_FIXTURE.ciri.id),
  roleSuggestions: relationshipKeys.roleSuggestions("наставник"),
  roster: relationshipKeys.roster({ bookId: BOOK_ID, sort: "name", term: "" }),
} as const;

const AFTER_SAVE = {
  bookSummary: "untouched",
  customTypes: "cleared",
  exploreSummary: "invalidated",
  list: "invalidated",
  relatedExploreSummary: "invalidated",
  roleSuggestions: "cleared",
  roster: "untouched",
} as const satisfies Record<keyof typeof SEEDED_KEYS, CacheEntryState>;

const SAVE_ROUTES = {
  create: { method: "POST", path: "/api/character-relationships", status: 201 },
  update: {
    method: "PATCH",
    path: `/api/character-relationships/${RELATIONSHIP_FIXTURE.relationshipId}`,
    status: 200,
  },
} as const satisfies Record<string, SavedRelationshipRoute>;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function cacheEntryState(client: QueryClient, queryKey: readonly unknown[]): CacheEntryState {
  const state = client.getQueryState(queryKey);
  if (state?.data === undefined) return "cleared";
  return state.isInvalidated ? "invalidated" : "untouched";
}

function cacheStates(client: QueryClient): Record<keyof typeof SEEDED_KEYS, CacheEntryState> {
  return {
    bookSummary: cacheEntryState(client, SEEDED_KEYS.bookSummary),
    customTypes: cacheEntryState(client, SEEDED_KEYS.customTypes),
    exploreSummary: cacheEntryState(client, SEEDED_KEYS.exploreSummary),
    list: cacheEntryState(client, SEEDED_KEYS.list),
    relatedExploreSummary: cacheEntryState(client, SEEDED_KEYS.relatedExploreSummary),
    roleSuggestions: cacheEntryState(client, SEEDED_KEYS.roleSuggestions),
    roster: cacheEntryState(client, SEEDED_KEYS.roster),
  };
}

function seededClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  for (const key of Object.values(SEEDED_KEYS)) client.setQueryData(key, {});
  return client;
}

function serveSavedRelationship({ method, path, status }: SavedRelationshipRoute) {
  fetchMock.mockImplementation((input, init) => {
    const pathname = new URL(String(input), "http://localhost").pathname;
    if (init?.method !== method || pathname !== path) {
      return Promise.reject(new Error(`unexpected fetch: ${init?.method ?? "GET"} ${pathname}`));
    }
    return Promise.resolve(
      new Response(JSON.stringify(makeEditableRelationship()), {
        headers: { "Content-Type": "application/json" },
        status,
      }),
    );
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("relationship saves refresh the suggestion dictionaries", () => {
  it("§11.3 E02 clears the custom type and role suggestions after a create and leaves the roster alone", async () => {
    serveSavedRelationship(SAVE_ROUTES.create);
    const client = seededClient();
    const { result } = renderHook(() => useCreateRelationship(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        category: "family",
        confirmWarnings: false,
        directionality: "directed",
        initialBookStates: [],
        isCanonical: false,
        sourceCharacterId: RELATIONSHIP_FIXTURE.geralt.id,
        targetCharacterId: RELATIONSHIP_FIXTURE.ciri.id,
        type: "guardian_of",
      }),
    );

    expect(cacheStates(client)).toEqual(AFTER_SAVE);
  });

  it("§11.3 E02 clears the custom type and role suggestions after an update and leaves the roster alone", async () => {
    serveSavedRelationship(SAVE_ROUTES.update);
    const client = seededClient();
    const { result } = renderHook(() => useUpdateRelationship(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        input: { confirmWarnings: false, sourceLabel: "наставник" },
        relationshipId: RELATIONSHIP_FIXTURE.relationshipId,
      }),
    );

    expect(cacheStates(client)).toEqual(AFTER_SAVE);
  });
});

describe("relationship saves with an unknown outcome", () => {
  const input = {
    category: "family",
    confirmWarnings: false,
    directionality: "directed",
    initialBookStates: [],
    isCanonical: false,
    sourceCharacterId: RELATIONSHIP_FIXTURE.geralt.id,
    targetCharacterId: RELATIONSHIP_FIXTURE.ciri.id,
    type: "guardian_of",
  } satisfies CreateCharacterRelationship;

  it.each([
    { list: "invalidated", status: 500 },
    { list: "untouched", status: 409 },
  ])("leaves the list $list after a $status create, with one request", async ({ list, status }) => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ message: "failed" }), { status })),
    );
    const client = seededClient();
    const { result } = renderHook(() => useCreateRelationship(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => expect(result.current.mutateAsync(input)).rejects.toThrow());

    expect(cacheStates(client).list).toBe(list);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("marks the list stale after an update that got no answer", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const client = seededClient();
    const { result } = renderHook(() => useUpdateRelationship(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      expect(
        result.current.mutateAsync({
          input: { confirmWarnings: false, isCanonical: true },
          relationshipId: RELATIONSHIP_FIXTURE.relationshipId,
        }),
      ).rejects.toThrow(),
    );

    expect(cacheStates(client).list).toBe("invalidated");
  });
});

describe("relationship changes and the explore summaries", () => {
  it("marks the summaries of both participants stale and keeps them on screen", async () => {
    const client = seededClient();

    await refreshRelationships(client);

    const { exploreSummary, relatedExploreSummary } = cacheStates(client);
    expect({ exploreSummary, relatedExploreSummary }).toEqual({
      exploreSummary: "invalidated",
      relatedExploreSummary: "invalidated",
    });
  });

  it("does not wait for a summary that never reloads", async () => {
    const client = seededClient();
    const summary = stalledQuery(client, SEEDED_KEYS.exploreSummary);

    await refreshRelationships(client);

    expect(summary.queryFn).toHaveBeenCalledOnce();
    expect(client.getQueryState(SEEDED_KEYS.exploreSummary)?.fetchStatus).toBe("fetching");
    summary.unsubscribe();
  });
});
