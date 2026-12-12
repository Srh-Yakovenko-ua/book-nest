import type { NoteView, Paginator } from "@app/shared";
import type { InfiniteData, QueryKey } from "@tanstack/react-query";

import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { bookKeys } from "@/features/books/api/book-keys";
import { createTestQueryClient } from "@/test-utils";

import { makeBookNote, makeSeriesNote } from "../model/notes.fixtures";
import { refreshAfterNoteMutation, writeUpdatedNote } from "./note-mutation-effects";
import { notesKeys } from "./notes-keys";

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
    expect(await staleAfter({ kind: "update", note: makeBookNote() })).toEqual({
      notedBookChapters: true,
      notedBookDeliveries: false,
      notedBookDetail: false,
      otherBookChapters: false,
      otherBookDetail: false,
    });
  });

  it.each(["create", "update", "delete"] as const)(
    "leaves every book query alone after a series note %s",
    async (kind) => {
      expect(await staleAfter({ kind, note: makeSeriesNote() })).toEqual({
        notedBookChapters: false,
        notedBookDeliveries: false,
        notedBookDetail: false,
        otherBookChapters: false,
        otherBookDetail: false,
      });
    },
  );
});

describe("writeUpdatedNote character scopes", () => {
  const CHARACTER_A = "11111111-1111-4111-8111-111111111111";
  const CHARACTER_B = "22222222-2222-4222-8222-222222222222";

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

  it("drops a note from the scope of the character it was unlinked from", () => {
    const { keys, queryClient } = seededClient(linkedTo(CHARACTER_A));

    writeUpdatedNote(queryClient, linkedTo(CHARACTER_B));

    expect(listIds(queryClient, keys.characterA)).toEqual([]);
    expect(queryClient.getQueryData<Paginator<NoteView>>(keys.previewA)?.items).toEqual([]);
    expect(listIds(queryClient, keys.plain)).toEqual(["note-1"]);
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

  it("drops a note that turned into a spoiler from a character filter", () => {
    const { keys, queryClient } = seededClient(linkedTo(CHARACTER_A));

    writeUpdatedNote(queryClient, { ...linkedTo(CHARACTER_A), isSpoiler: true });

    expect(listIds(queryClient, keys.anyCharacter)).toEqual([]);
    expect(listIds(queryClient, keys.characterA)).toEqual(["note-1"]);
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
