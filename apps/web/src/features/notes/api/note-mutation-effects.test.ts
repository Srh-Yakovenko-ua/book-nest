import type { NoteView, Paginator } from "@app/shared";
import type { InfiniteData, QueryKey } from "@tanstack/react-query";

import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { bookKeys } from "@/features/books/api/book-keys";
import { characterKeys } from "@/features/characters/api/character-keys";
import { queryClientWrapper, staleFlags, stalledQuery } from "@/test-query-cache";
import { createTestQueryClient } from "@/test-utils";

import { makeBookNote, makeSeriesNote } from "../model/notes.fixtures";
import {
  cachedBookNoteCharacterIds,
  refreshAfterNoteMutation,
  writeUpdatedNote,
} from "./note-mutation-effects";
import { notesKeys } from "./notes-keys";
import { useUpdateNote } from "./use-update-note";

const CHARACTER_A = "11111111-1111-4111-8111-111111111111";
const CHARACTER_B = "22222222-2222-4222-8222-222222222222";
const CHARACTER_C = "33333333-3333-4333-8333-333333333333";

async function invalidatedAfter(
  mutation: Parameters<typeof refreshAfterNoteMutation>[1],
): Promise<QueryKey[]> {
  const queryClient = createTestQueryClient();
  const spy = vi.spyOn(queryClient, "invalidateQueries");

  await refreshAfterNoteMutation(queryClient, mutation);

  return spy.mock.calls.flatMap(([filters]) =>
    filters?.queryKey === undefined ? [] : [filters.queryKey],
  );
}

function linkedTo(...characterIds: string[]) {
  return makeBookNote({
    characters: characterIds.map((characterId) => ({
      avatar: null,
      characterId,
      displayName: null,
      name: characterId,
      portrait: null,
    })),
  });
}

function page(items: NoteView[]): Paginator<NoteView> {
  return { items, page: 1, pagesCount: 1, pageSize: 20, totalCount: items.length };
}

describe("refreshAfterNoteMutation overviews", () => {
  it("refreshes both overviews after a series note is deleted", async () => {
    const keys = await invalidatedAfter({ kind: "delete", note: makeSeriesNote() });

    expect(keys).toContainEqual(notesKeys.archivePart("books", "overview"));
    expect(keys).toContainEqual(notesKeys.archivePart("series", "overview"));
  });

  it("refreshes both overviews after a book note is deleted", async () => {
    const keys = await invalidatedAfter({ kind: "delete", note: makeBookNote() });

    expect(keys).toContainEqual(notesKeys.archivePart("books", "overview"));
    expect(keys).toContainEqual(notesKeys.archivePart("series", "overview"));
  });

  it("leaves the Books overview alone after a series note is created", async () => {
    const keys = await invalidatedAfter({ kind: "create", note: makeSeriesNote() });

    expect(keys).not.toContainEqual(notesKeys.archivePart("books", "overview"));
  });
});

describe("refreshAfterNoteMutation book queries", () => {
  const SEEDED_KEYS = {
    notedBookChapters: bookKeys.chapters("book-1"),
    notedBookDeliveries: bookKeys.deliveryHistory("book-1"),
    notedBookDetail: bookKeys.detail("book-1"),
    otherBookChapters: bookKeys.chapters("book-2"),
    otherBookDetail: bookKeys.detail("book-2"),
  } as const;

  async function staleAfter(mutation: Parameters<typeof refreshAfterNoteMutation>[1]) {
    const queryClient = new QueryClient();
    for (const key of Object.values(SEEDED_KEYS)) queryClient.setQueryData(key, {});

    await refreshAfterNoteMutation(queryClient, mutation);

    return {
      notedBookChapters: queryClient.getQueryState(SEEDED_KEYS.notedBookChapters)?.isInvalidated,
      notedBookDeliveries: queryClient.getQueryState(SEEDED_KEYS.notedBookDeliveries)
        ?.isInvalidated,
      notedBookDetail: queryClient.getQueryState(SEEDED_KEYS.notedBookDetail)?.isInvalidated,
      otherBookChapters: queryClient.getQueryState(SEEDED_KEYS.otherBookChapters)?.isInvalidated,
      otherBookDetail: queryClient.getQueryState(SEEDED_KEYS.otherBookDetail)?.isInvalidated,
    };
  }

  it.each(["create", "delete"] as const)(
    "marks only the noted book's detail and chapters stale after a book note %s",
    async (kind) => {
      expect(await staleAfter({ kind, note: makeBookNote() })).toEqual({
        notedBookChapters: true,
        notedBookDeliveries: false,
        notedBookDetail: true,
        otherBookChapters: false,
        otherBookDetail: false,
      });
    },
  );

  it("keeps the book detail fresh after a book note update", async () => {
    expect(
      await staleAfter({ kind: "update", note: makeBookNote(), previousCharacterIds: [] }),
    ).toEqual({
      notedBookChapters: true,
      notedBookDeliveries: false,
      notedBookDetail: false,
      otherBookChapters: false,
      otherBookDetail: false,
    });
  });

  it.each<Parameters<typeof refreshAfterNoteMutation>[1]>([
    { kind: "create", note: makeSeriesNote() },
    { kind: "update", note: makeSeriesNote(), previousCharacterIds: [] },
    { kind: "delete", note: makeSeriesNote() },
  ])("leaves every book query alone after a series note $kind", async (mutation) => {
    expect(await staleAfter(mutation)).toEqual({
      notedBookChapters: false,
      notedBookDeliveries: false,
      notedBookDetail: false,
      otherBookChapters: false,
      otherBookDetail: false,
    });
  });
});

describe("note mutations and the explore summaries of the linked characters", () => {
  const SUMMARY_KEYS = [CHARACTER_A, CHARACTER_B, CHARACTER_C].map((characterId) =>
    characterKeys.exploreSummary(characterId),
  );
  const LIST_KEY = notesKeys.archiveList({
    filter: "all",
    pageSize: 20,
    scope: "books",
    sort: "newest",
  });

  function clientWithSummaries() {
    const queryClient = new QueryClient();
    for (const key of SUMMARY_KEYS) queryClient.setQueryData(key, {});
    return queryClient;
  }

  async function saveNote(queryClient: QueryClient, saved: NoteView) {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify(saved), {
            headers: { "Content-Type": "application/json" },
            status: 200,
          }),
        ),
      ),
    );
    const { result } = renderHook(() => useUpdateNote(), {
      wrapper: queryClientWrapper(queryClient),
    });
    await act(() =>
      result.current.mutateAsync({
        input: { characterIds: saved.characters.map(({ characterId }) => characterId) },
        noteId: saved.id,
      }),
    );
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each<{
    mutation: Parameters<typeof refreshAfterNoteMutation>[1];
    name: string;
    stale: boolean[];
  }>([
    {
      mutation: { kind: "create", note: linkedTo(CHARACTER_A) },
      name: "a created note touches its character",
      stale: [true, false, false],
    },
    {
      mutation: { kind: "delete", note: linkedTo(CHARACTER_A, CHARACTER_B) },
      name: "a deleted note touches all its characters",
      stale: [true, true, false],
    },
    {
      mutation: {
        kind: "update",
        note: linkedTo(CHARACTER_B),
        previousCharacterIds: [CHARACTER_A],
      },
      name: "a note moved to another character touches both",
      stale: [true, true, false],
    },
    {
      mutation: { kind: "update", note: linkedTo(), previousCharacterIds: [CHARACTER_A] },
      name: "an unlinked note touches the character it left",
      stale: [true, false, false],
    },
    {
      mutation: { kind: "update", note: linkedTo(CHARACTER_A), previousCharacterIds: null },
      name: "an update with unknown previous links touches the whole family",
      stale: [true, true, true],
    },
    {
      mutation: { kind: "update", note: linkedTo(), previousCharacterIds: [] },
      name: "an update without links before and after touches nothing",
      stale: [false, false, false],
    },
    {
      mutation: { kind: "create", note: linkedTo() },
      name: "a created note without links touches nothing",
      stale: [false, false, false],
    },
    {
      mutation: { kind: "update", note: makeSeriesNote(), previousCharacterIds: null },
      name: "a series note touches nothing",
      stale: [false, false, false],
    },
  ])("$name", async ({ mutation, stale }) => {
    const queryClient = clientWithSummaries();

    await refreshAfterNoteMutation(queryClient, mutation);

    expect(staleFlags(queryClient, SUMMARY_KEYS)).toEqual(stale);
  });

  it("does not wait for a summary that never reloads", async () => {
    const queryClient = clientWithSummaries();
    const summaryKey = characterKeys.exploreSummary(CHARACTER_A);
    const summary = stalledQuery(queryClient, summaryKey);

    await refreshAfterNoteMutation(queryClient, { kind: "create", note: linkedTo(CHARACTER_A) });

    expect(summary.queryFn).toHaveBeenCalledOnce();
    expect(queryClient.getQueryState(summaryKey)?.fetchStatus).toBe("fetching");
    summary.unsubscribe();
  });

  it("refreshes the character a saved note was unlinked from along with the new one", async () => {
    const queryClient = clientWithSummaries();
    queryClient.setQueryData(LIST_KEY, {
      pageParams: [1],
      pages: [page([linkedTo(CHARACTER_A)])],
    });

    await saveNote(queryClient, linkedTo(CHARACTER_B));

    expect(staleFlags(queryClient, SUMMARY_KEYS)).toEqual([true, true, false]);
  });

  it("refreshes every summary when the saved note was never cached", async () => {
    const queryClient = clientWithSummaries();

    await saveNote(queryClient, linkedTo(CHARACTER_B));

    expect(staleFlags(queryClient, SUMMARY_KEYS)).toEqual([true, true, true]);
  });

  it("collects the links of a note from every cached version of it", () => {
    const queryClient = new QueryClient();
    const otherNote = { ...linkedTo("other-character"), id: "note-2" };
    queryClient.setQueryData(LIST_KEY, {
      pageParams: [1],
      pages: [page([otherNote]), page([linkedTo(CHARACTER_A)])],
    });
    queryClient.setQueryData(
      notesKeys.characterPreview({ contextCharacterId: CHARACTER_B }),
      page([linkedTo(CHARACTER_B)]),
    );
    queryClient.setQueryData(notesKeys.byBook("book-1"), {
      notes: [linkedTo(CHARACTER_C)],
      totalCount: 1,
    });

    expect(cachedBookNoteCharacterIds(queryClient, { noteId: "note-1" })).toEqual([
      CHARACTER_A,
      CHARACTER_B,
      CHARACTER_C,
    ]);
    expect(cachedBookNoteCharacterIds(queryClient, { noteId: "note-3" })).toBeNull();
  });
});

describe("writeUpdatedNote character scopes", () => {
  function seededClient(...stored: NoteView[]) {
    const queryClient = new QueryClient();
    const keys = {
      anyCharacter: notesKeys.archiveList({
        character: [CHARACTER_A],
        filter: "all",
        pageSize: 20,
        scope: "books",
        sort: "newest",
      }),
      characterA: notesKeys.archiveList({
        contextCharacterId: CHARACTER_A,
        filter: "all",
        pageSize: 20,
        scope: "books",
        sort: "newest",
      }),
      plain: notesKeys.archiveList({
        filter: "all",
        pageSize: 20,
        scope: "books",
        sort: "newest",
      }),
      previewA: notesKeys.characterPreview({ contextCharacterId: CHARACTER_A }),
    };
    queryClient.setQueryData(keys.plain, { pageParams: [1], pages: [page(stored)] });
    queryClient.setQueryData(keys.characterA, { pageParams: [1], pages: [page(stored)] });
    queryClient.setQueryData(keys.anyCharacter, { pageParams: [1], pages: [page(stored)] });
    queryClient.setQueryData(keys.previewA, page(stored));
    return { keys, queryClient };
  }

  function listIds(queryClient: QueryClient, key: QueryKey): string[] {
    const data = queryClient.getQueryData<InfiniteData<Paginator<NoteView>>>(key);
    return data?.pages.flatMap((entry) => entry.items.map(({ id }) => id)) ?? [];
  }

  it("keeps the rows and the total of a character together until the canonical read", () => {
    const linked = linkedTo(CHARACTER_A);
    const { keys, queryClient } = seededClient(linked);

    writeUpdatedNote(queryClient, linkedTo(CHARACTER_B));

    expect(queryClient.getQueryData(keys.characterA)).toEqual({
      pageParams: [1],
      pages: [page([linked])],
    });
    expect(queryClient.getQueryData(keys.previewA)).toEqual(page([linked]));
    expect(listIds(queryClient, keys.plain)).toEqual(["note-1"]);
  });

  it("shows the rows and the total of the server after an unlinked note is saved", async () => {
    const { keys, queryClient } = seededClient(linkedTo(CHARACTER_A));
    const canonical = { pageParams: [1], pages: [page([])] };
    const queryFn = vi.fn(() => Promise.resolve(canonical));
    const observer = new QueryObserver(queryClient, {
      queryFn,
      queryKey: keys.characterA,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => undefined);

    writeUpdatedNote(queryClient, linkedTo(CHARACTER_B));
    await refreshAfterNoteMutation(queryClient, {
      kind: "update",
      note: linkedTo(CHARACTER_B),
      previousCharacterIds: [CHARACTER_A],
    });

    expect(queryClient.getQueryData(keys.characterA)).toEqual(canonical);
    expect(queryFn).toHaveBeenCalledOnce();
    unsubscribe();
  });

  it("keeps the previous list and marks it stale when the canonical read fails", async () => {
    const linked = linkedTo(CHARACTER_A);
    const { keys, queryClient } = seededClient(linked);
    const observer = new QueryObserver(queryClient, {
      queryFn: () => Promise.reject(new Error("offline")),
      queryKey: keys.characterA,
      retry: false,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => undefined);

    writeUpdatedNote(queryClient, linkedTo(CHARACTER_B));
    await refreshAfterNoteMutation(queryClient, {
      kind: "update",
      note: linkedTo(CHARACTER_B),
      previousCharacterIds: [CHARACTER_A],
    });

    expect(observer.getCurrentResult()).toMatchObject({
      data: { pages: [page([linked])] },
      isRefetchError: true,
    });
    unsubscribe();
  });

  it("patches the note in place while it stays linked", () => {
    const { keys, queryClient } = seededClient(linkedTo(CHARACTER_A));
    const updated = { ...linkedTo(CHARACTER_A, CHARACTER_B), text: "Оновлено" };

    writeUpdatedNote(queryClient, updated);

    const [stored] =
      queryClient.getQueryData<InfiniteData<Paginator<NoteView>>>(keys.characterA)?.pages[0]
        ?.items ?? [];
    expect(stored?.text).toBe("Оновлено");
  });

  it.each<{ change: Partial<NoteView>; name: string }>([
    { change: { isSpoiler: true }, name: "that became a spoiler" },
    { change: { page: 42 }, name: "moved to another page" },
  ])("replaces a note $name in place in the list and preview of its character", ({ change }) => {
    const before = { ...linkedTo(CHARACTER_A), id: "note-before" };
    const after = { ...linkedTo(CHARACTER_A), id: "note-after" };
    const { keys, queryClient } = seededClient(before, linkedTo(CHARACTER_A), after);
    const updated = { ...linkedTo(CHARACTER_A), ...change };

    writeUpdatedNote(queryClient, updated);

    const list = queryClient.getQueryData<InfiniteData<Paginator<NoteView>>>(keys.characterA);
    const preview = queryClient.getQueryData<Paginator<NoteView>>(keys.previewA);
    expect(list?.pages[0]?.items).toEqual([before, updated, after]);
    expect(preview?.items).toEqual([before, updated, after]);
  });

  it("leaves the row of a filtered list to the refetch when the note may have left the filter", () => {
    const { queryClient } = seededClient();
    const params = { pageSize: 20, scope: "books", sort: "newest" } as const;
    const favorites = notesKeys.archiveList({ ...params, filter: "favorite" });
    const everything = notesKeys.archiveList({ ...params, filter: "all" });
    const favorite = { ...linkedTo(CHARACTER_A), isFavorite: true };
    for (const key of [favorites, everything]) {
      queryClient.setQueryData(key, { pageParams: [1], pages: [page([favorite])] });
    }
    const updated = { ...favorite, isFavorite: false };

    writeUpdatedNote(queryClient, updated);

    expect(queryClient.getQueryData(favorites)).toMatchObject({ pages: [{ items: [favorite] }] });
    expect(queryClient.getQueryData(everything)).toMatchObject({ pages: [{ items: [updated] }] });
  });

  it("closes a note that turned into a spoiler in every list without changing the totals", () => {
    const { keys, queryClient } = seededClient(linkedTo(CHARACTER_A));
    const updated = { ...linkedTo(CHARACTER_A), isSpoiler: true };

    writeUpdatedNote(queryClient, updated);

    for (const key of [keys.anyCharacter, keys.characterA, keys.plain]) {
      expect(queryClient.getQueryData(key)).toEqual({ pageParams: [1], pages: [page([updated])] });
    }
  });
});

describe("notesKeys character filters", () => {
  it("keys the same character selection the same way in any order", () => {
    const base = { filter: "all", pageSize: 20, scope: "books", sort: "newest" } as const;

    expect(notesKeys.archiveList({ ...base, character: ["b", "a"] })).toEqual(
      notesKeys.archiveList({ ...base, character: ["a", "b"] }),
    );
  });
});
