import "@testing-library/jest-dom/vitest";
import { TAG_ERROR_CODES } from "@app/shared";
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bookKeys } from "@/features/books/api/book-keys";
import { useBulkAddTags, useDeleteBook } from "@/features/books/api/use-book-actions";
import { useUpdateBook } from "@/features/books/api/use-update-book";
import { makeBookView } from "@/features/books/components/book-details.fixtures";
import { characterKeys } from "@/features/characters/api/character-keys";
import { useSoftDeleteCharacter } from "@/features/characters/api/use-soft-delete-character";
import { useUpdateBookCharacter } from "@/features/characters/api/use-update-book-character";
import {
  makeCharacterDetails,
  makeDeletionResult,
} from "@/features/characters/model/characters.fixtures";
import { genresKeys } from "@/features/genres/api/genres-keys";
import { seriesKeys } from "@/features/series/api/series-keys";
import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import { queryClientWrapper } from "@/test-query-cache";

import { tagsKeys } from "./tags-keys";
import { useCreateTag } from "./use-create-tag";
import { useDeleteTag } from "./use-delete-tag";
import { useUpdateTag } from "./use-update-tag";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CHARACTER_ID = "11111111-1111-4111-8111-111111111111";
const TAG_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SERIES_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const TAG_KEYS = {
  catalog: tagsKeys.catalog({ filter: "all", sort: "usage_count_desc" }),
  facets: tagsKeys.facets({}),
  picker: tagsKeys.picker(""),
  summary: tagsKeys.summary,
} as const;

const TAGGED_ENTITY_KEYS = {
  book: bookKeys.detail(BOOK_ID),
  character: characterKeys.search({}),
  series: seriesKeys.detail(SERIES_ID),
} as const;

const INVALIDATED = {
  aggregatesOnly: { catalog: true, facets: true, picker: false, summary: true },
  everything: { catalog: true, facets: true, picker: true, summary: true },
  nothing: { catalog: false, facets: false, picker: false, summary: false },
} as const;

const GENRE_KEYS = [
  genresKeys.facets({}),
  genresKeys.overview,
  genresKeys.stats({ filter: "all", sort: "books_count_desc" }),
  genresKeys.summary,
] as const;

const CREATED_TAG = {
  color: "parchment",
  createdAt: "2026-09-23T10:00:00.000Z",
  description: null,
  id: TAG_ID,
  lastUsedAt: null,
  name: "found family",
  normalizedName: "found family",
  type: "custom",
  updatedAt: "2026-09-23T10:00:00.000Z",
};

const DELETION_PREVIEW = {
  cached: { bookLinksCount: 3, characterLinksCount: 0, expectedImpact: "tag-impact-1" },
  changed: { bookLinksCount: 2, characterLinksCount: 1, expectedImpact: "tag-impact-2" },
  key: tagsKeys.deletionPreview(TAG_ID),
} as const;

const SESSION_ENDINGS = [
  { endSession: clearRecoveryFeedback, way: "signed out" },
  { endSession: () => signInAs("reader-b"), way: "switched accounts" },
];

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  signInAs("reader-a");
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("relationship mutations refresh the Tags page but not the picker", () => {
  it("refreshes catalog, facets and summary after deleting a book", async () => {
    replyWith({
      bookId: BOOK_ID,
      deletedAt: "2026-12-19T10:00:00.000Z",
      purgeAt: "2027-01-18T10:00:00.000Z",
    });
    const client = seededClient();
    const { result } = renderHook(() => useDeleteBook(), { wrapper: queryClientWrapper(client) });

    await act(() => result.current.mutateAsync(BOOK_ID));

    expect(tagInvalidation(client)).toEqual(INVALIDATED.aggregatesOnly);
  });

  it("refreshes catalog, facets and summary after re-tagging a character", async () => {
    replyWith(makeCharacterDetails({ id: CHARACTER_ID }));
    const client = seededClient();
    const { result } = renderHook(() => useUpdateBookCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        bookId: BOOK_ID,
        characterId: CHARACTER_ID,
        input: { tagIds: [TAG_ID] },
      }),
    );

    expect(tagInvalidation(client)).toEqual(INVALIDATED.aggregatesOnly);
  });

  it("refreshes catalog, facets and summary after soft-deleting a character", async () => {
    replyWith(makeDeletionResult({ characterId: CHARACTER_ID }));
    const client = seededClient();
    const { result } = renderHook(() => useSoftDeleteCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({ characterId: CHARACTER_ID, expectedImpact: "impact-1" }),
    );

    expect(tagInvalidation(client)).toEqual(INVALIDATED.aggregatesOnly);
  });
});

describe("book tagging by name can create tags, so the picker refreshes too", () => {
  it("refreshes aggregates and the picker after a bulk tag assignment", async () => {
    replyWith({ affected: 2 });
    const client = seededClient();
    const { result } = renderHook(() => useBulkAddTags(), { wrapper: queryClientWrapper(client) });

    await act(() => result.current.mutateAsync({ bookIds: [BOOK_ID], tags: ["found family"] }));

    expect(tagInvalidation(client)).toEqual(INVALIDATED.everything);
  });

  it("refreshes aggregates and the picker after a book edit", async () => {
    replyWith(makeBookView({ id: BOOK_ID }));
    const client = seededClient();
    const { result } = renderHook(() => useUpdateBook(BOOK_ID), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({ expectedEdit: { tags: "tags-v1" }, tags: ["found family"] }),
    );

    expect(tagInvalidation(client)).toEqual(INVALIDATED.everything);
  });
});

describe("book edits without tags leave the Tags page alone", () => {
  it("does not refresh tag aggregates or the picker after a tagless book edit", async () => {
    replyWith(makeBookView({ id: BOOK_ID }));
    const client = seededClient();
    const { result } = renderHook(() => useUpdateBook(BOOK_ID), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({ expectedEdit: { title: "title-v1" }, title: "Renamed" }),
    );

    expect(tagInvalidation(client)).toEqual(INVALIDATED.nothing);
  });
});

describe("Tag metadata mutations", () => {
  it("refresh the picker and aggregates but never Genres after a create", async () => {
    replyWith(CREATED_TAG, 201);
    const client = seededClient();
    const { result } = renderHook(() => useCreateTag(), { wrapper: queryClientWrapper(client) });

    await act(() =>
      result.current.mutateAsync({ color: "parchment", name: "found family", type: "custom" }),
    );

    expect(tagInvalidation(client)).toEqual(INVALIDATED.everything);
    expect(genreInvalidation(client)).toEqual([false, false, false, false]);
  });

  it("refresh the picker and aggregates but never Genres after a rename", async () => {
    replyWith(CREATED_TAG);
    const client = seededClient();
    const { result } = renderHook(() => useUpdateTag(), { wrapper: queryClientWrapper(client) });

    await act(() => result.current.mutateAsync({ id: TAG_ID, input: { name: "found family" } }));

    expect(tagInvalidation(client)).toEqual(INVALIDATED.everything);
    expect(genreInvalidation(client)).toEqual([false, false, false, false]);
  });

  it("refresh the picker and aggregates but never Genres after a delete", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
    const client = seededClient();
    const { result } = renderHook(() => useDeleteTag(), { wrapper: queryClientWrapper(client) });

    await act(() => result.current.mutateAsync({ expectedImpact: "tag-impact-1", tagId: TAG_ID }));

    expect(tagInvalidation(client)).toEqual(INVALIDATED.everything);
    expect(genreInvalidation(client)).toEqual([false, false, false, false]);
  });

  it("refresh the picker, aggregates and tagged entities but never Genres after a delete fails with a 500", async () => {
    replyWith({ message: "Internal server error" }, 500);
    const client = seededClient();
    const { result } = renderHook(() => useDeleteTag(), { wrapper: queryClientWrapper(client) });

    await act(() =>
      expect(
        result.current.mutateAsync({ expectedImpact: "tag-impact-1", tagId: TAG_ID }),
      ).rejects.toMatchObject({ status: 500 }),
    );

    expect(tagInvalidation(client)).toEqual(INVALIDATED.everything);
    expect(taggedEntityInvalidation(client)).toEqual({ book: true, character: true, series: true });
    expect(genreInvalidation(client)).toEqual([false, false, false, false]);
  });

  it("refresh the picker, aggregates and tagged entities but never Genres after a delete hits a network error", async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
    const client = seededClient();
    const { result } = renderHook(() => useDeleteTag(), { wrapper: queryClientWrapper(client) });

    await act(() =>
      expect(
        result.current.mutateAsync({ expectedImpact: "tag-impact-1", tagId: TAG_ID }),
      ).rejects.toThrow("Failed to fetch"),
    );

    expect(tagInvalidation(client)).toEqual(INVALIDATED.everything);
    expect(taggedEntityInvalidation(client)).toEqual({ book: true, character: true, series: true });
    expect(genreInvalidation(client)).toEqual([false, false, false, false]);
  });

  it("refresh nothing after a delete is rejected with a 404 that is not an impact change", async () => {
    replyWith({ code: "tag_not_found", message: "Tag not found" }, 404);
    const client = seededClient();
    const { result } = renderHook(() => useDeleteTag(), { wrapper: queryClientWrapper(client) });

    await act(() =>
      expect(
        result.current.mutateAsync({ expectedImpact: "tag-impact-1", tagId: TAG_ID }),
      ).rejects.toMatchObject({ code: "tag_not_found", status: 404 }),
    );

    expect(tagInvalidation(client)).toEqual(INVALIDATED.nothing);
    expect(taggedEntityInvalidation(client)).toEqual({
      book: false,
      character: false,
      series: false,
    });
    expect(genreInvalidation(client)).toEqual([false, false, false, false]);
  });
});

describe("an impact that changed while a tag delete was in flight", () => {
  it.each(SESSION_ENDINGS)(
    "leaves the cached deletion preview alone once the user $way",
    async ({ endSession }) => {
      const client = seededClient();
      client.setQueryData(DELETION_PREVIEW.key, DELETION_PREVIEW.cached);

      await deleteTagWithChangedImpact({ beforeResponse: endSession, client });

      expect(client.getQueryData(DELETION_PREVIEW.key)).toEqual(DELETION_PREVIEW.cached);
      expect(isInvalidated(client, DELETION_PREVIEW.key)).toBe(false);
    },
  );

  it("replaces the cached deletion preview within the same session", async () => {
    const client = seededClient();
    client.setQueryData(DELETION_PREVIEW.key, DELETION_PREVIEW.cached);

    await deleteTagWithChangedImpact({ client });

    expect(client.getQueryData(DELETION_PREVIEW.key)).toEqual(DELETION_PREVIEW.changed);
  });
});

async function deleteTagWithChangedImpact({
  beforeResponse,
  client,
}: {
  beforeResponse?: () => void;
  client: QueryClient;
}) {
  let release: (response: Response) => void = () => undefined;
  fetchMock.mockImplementation(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  const { result } = renderHook(() => useDeleteTag(), { wrapper: queryClientWrapper(client) });
  const failure = result.current
    .mutateAsync({ expectedImpact: "tag-impact-1", tagId: TAG_ID })
    .catch((error: unknown) => error);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  beforeResponse?.();
  release(
    jsonResponse(
      {
        code: TAG_ERROR_CODES.impactChanged,
        details: { preview: DELETION_PREVIEW.changed },
        message: "changed",
      },
      409,
    ),
  );
  expect(await act(() => failure)).toBeInstanceOf(Error);
}

function genreInvalidation(client: QueryClient): boolean[] {
  return GENRE_KEYS.map((key) => isInvalidated(client, key));
}

function isInvalidated(client: QueryClient, queryKey: readonly unknown[]): boolean {
  return client.getQueryState(queryKey)?.isInvalidated ?? false;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function replyWith(body: unknown, status = 200) {
  fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(body, status)));
}

function seededClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  for (const key of [...Object.values(TAG_KEYS), ...GENRE_KEYS]) client.setQueryData(key, {});
  for (const key of Object.values(TAGGED_ENTITY_KEYS)) client.setQueryData(key, {});
  return client;
}

function signInAs(userId: string) {
  registerAuthBridge({
    getAccessToken: () => null,
    getGeneration: () => 0,
    getUserId: () => userId,
    refresh: () => Promise.resolve("token"),
  });
}

function taggedEntityInvalidation(client: QueryClient) {
  return {
    book: isInvalidated(client, TAGGED_ENTITY_KEYS.book),
    character: isInvalidated(client, TAGGED_ENTITY_KEYS.character),
    series: isInvalidated(client, TAGGED_ENTITY_KEYS.series),
  };
}

function tagInvalidation(client: QueryClient) {
  return {
    catalog: isInvalidated(client, TAG_KEYS.catalog),
    facets: isInvalidated(client, TAG_KEYS.facets),
    picker: isInvalidated(client, TAG_KEYS.picker),
    summary: isInvalidated(client, TAG_KEYS.summary),
  };
}
