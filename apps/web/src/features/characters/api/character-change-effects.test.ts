import type { QueryKey } from "@tanstack/react-query";

import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { bookKeys } from "@/features/books/api/book-keys";
import { relationshipKeys } from "@/features/character-relationships/api/relationship-keys";
import { notesKeys } from "@/features/notes/api/notes-keys";
import { seriesKeys } from "@/features/series/api/series-keys";
import { tagsKeys } from "@/features/tags/api/tags-keys";
import {
  cacheStatuses,
  seededClient,
  staleFlags,
  stalledQuery,
  watchedQuery,
} from "@/test-query-cache";

import { characterChangeEffects } from "./character-change-effects";
import { characterKeys } from "./character-keys";

const KEYS = {
  bookDetail: bookKeys.detail("book-1"),
  chapters: bookKeys.chapters("book-1"),
  notes: notesKeys.archiveSummary("books"),
  otherChapters: bookKeys.chapters("book-2"),
  overview: characterKeys.overview(),
  tagSummary: tagsKeys.summary,
} as const satisfies Record<string, QueryKey>;

describe("characterChangeEffects.characterRemoved", () => {
  it("drops the unwatched views of the deleted character and refreshes the other ones", async () => {
    const keys = [
      characterKeys.details("char-1", {}),
      characterKeys.books("char-1"),
      characterKeys.exploreSummary("char-1"),
      characterKeys.exploreSummary("char-2"),
      KEYS.overview,
    ];
    const client = seededClient(keys);

    await characterChangeEffects.characterRemoved(client, "char-1");

    expect(cacheStatuses(client, keys)).toEqual([
      "removed",
      "removed",
      "removed",
      "stale",
      "stale",
    ]);
  });

  it("reads the open views once and neither the deleted character nor its preview", async () => {
    const client = new QueryClient();
    const overview = await watchedQuery(client, KEYS.overview);
    const otherSummary = await watchedQuery(client, characterKeys.exploreSummary("char-2"));
    const details = await watchedQuery(client, characterKeys.details("char-1", {}));
    const preview = await watchedQuery(client, characterKeys.deletionPreview("char-1"));

    await characterChangeEffects.characterRemoved(client, "char-1");

    expect(overview.queryFn).toHaveBeenCalledTimes(2);
    expect(otherSummary.queryFn).toHaveBeenCalledTimes(2);
    expect(details.queryFn).toHaveBeenCalledTimes(1);
    expect(preview.queryFn).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(characterKeys.details("char-1", {}))).toBeUndefined();
  });
});

describe("characterChangeEffects", () => {
  it.each<Parameters<typeof characterChangeEffects.charactersChanged>[1]>([
    { change: "createdInBook" },
    { change: "restored" },
    { change: "softDeleted" },
    { bookId: "book-1", change: "unlinkedFromBook" },
    { bookId: "book-1", change: "updatedInBook" },
  ])("refreshes the per-book explore summaries after $change", async (input) => {
    const keys = [characterKeys.exploreSummary("char-1"), KEYS.bookDetail];
    const client = seededClient(keys);

    await characterChangeEffects.charactersChanged(client, input);

    expect(staleFlags(client, keys)).toEqual([true, false]);
  });

  it("refreshes the character overview, the book's chapters and the tag summary after an edit in a book", async () => {
    const keys = [KEYS.overview, KEYS.chapters, KEYS.tagSummary];
    const client = seededClient(keys);

    await characterChangeEffects.charactersChanged(client, {
      bookId: "book-1",
      change: "updatedInBook",
    });

    expect(staleFlags(client, keys)).toEqual([true, true, true]);
  });

  it("leaves other books' chapters and the book detail fresh after an edit in a book", async () => {
    const keys = [KEYS.chapters, KEYS.otherChapters, KEYS.bookDetail];
    const client = seededClient(keys);

    await characterChangeEffects.charactersChanged(client, {
      bookId: "book-1",
      change: "updatedInBook",
    });

    expect(staleFlags(client, keys)).toEqual([true, false, false]);
  });

  it("refreshes the book's chapters and the notes but not the tag summary after a character is unlinked", async () => {
    const keys = [KEYS.chapters, KEYS.notes, KEYS.tagSummary];
    const client = seededClient(keys);

    await characterChangeEffects.charactersChanged(client, {
      bookId: "book-1",
      change: "unlinkedFromBook",
    });

    expect(staleFlags(client, keys)).toEqual([true, true, false]);
  });

  it.each(["softDeleted", "restored"] as const)(
    "refreshes every book's chapters, the tag summary and the notes but not book details after a character is %s",
    async (change) => {
      const keys = [
        KEYS.chapters,
        KEYS.otherChapters,
        KEYS.tagSummary,
        KEYS.notes,
        KEYS.bookDetail,
      ];
      const client = seededClient(keys);

      await characterChangeEffects.charactersChanged(client, { change });

      expect(staleFlags(client, keys)).toEqual([true, true, true, true, false]);
    },
  );

  it.each<Parameters<typeof characterChangeEffects.charactersChanged>[1]>([
    { change: "softDeleted" },
    { bookId: "book-1", change: "unlinkedFromBook" },
  ])("takes the relationship graph and series cast away at once after $change", (input) => {
    const client = seededClient([KEYS.overview]);
    const graph = stalledQuery(client, relationshipKeys.graphScope);
    const cast = stalledQuery(client, seriesKeys.charactersScope("series-1"));

    void characterChangeEffects.charactersChanged(client, input);

    expect(client.getQueryData(relationshipKeys.graphScope)).toBeUndefined();
    expect(client.getQueryData(seriesKeys.charactersScope("series-1"))).toBeUndefined();
    expect(client.getQueryData(KEYS.overview)).toEqual({});
    expect(graph.queryFn).toHaveBeenCalledTimes(1);
    expect(cast.queryFn).toHaveBeenCalledTimes(1);
  });

  it("keeps the relationship graph and series cast on screen after a rename", () => {
    const keys = [relationshipKeys.graphScope, seriesKeys.charactersScope("series-1")];
    const client = seededClient(keys);

    void characterChangeEffects.charactersChanged(client, { change: "renamed" });

    expect(keys.map((key) => client.getQueryData(key))).toEqual([{}, {}]);
    expect(staleFlags(client, keys)).toEqual([true, true]);
  });

  it("refreshes the character overview and the notes after a rename", async () => {
    const keys = [KEYS.overview, KEYS.notes];
    const client = seededClient(keys);

    await characterChangeEffects.charactersChanged(client, { change: "renamed" });

    expect(staleFlags(client, keys)).toEqual([true, true]);
  });

  it("refreshes the character overview but leaves the notes fresh after an update that keeps the name", async () => {
    const keys = [KEYS.overview, KEYS.notes];
    const client = seededClient(keys);

    await characterChangeEffects.charactersChanged(client, { change: "updated" });

    expect(staleFlags(client, keys)).toEqual([true, false]);
  });

  it("refreshes the notes and only that book's chapters after a rename in a book", async () => {
    const keys = [KEYS.notes, KEYS.chapters, KEYS.otherChapters];
    const client = seededClient(keys);

    await characterChangeEffects.charactersChanged(client, {
      bookId: "book-1",
      change: "renamedInBook",
    });

    expect(staleFlags(client, keys)).toEqual([true, true, false]);
  });

  it("refreshes the book's chapters but leaves the notes fresh after an edit in a book that keeps the name", async () => {
    const keys = [KEYS.chapters, KEYS.notes];
    const client = seededClient(keys);

    await characterChangeEffects.charactersChanged(client, {
      bookId: "book-1",
      change: "updatedInBook",
    });

    expect(staleFlags(client, keys)).toEqual([true, false]);
  });

  it("refreshes the character overview, the tag summary and the notes but not chapters after a character is created in a book", async () => {
    const keys = [KEYS.overview, KEYS.tagSummary, KEYS.notes, KEYS.chapters];
    const client = seededClient(keys);

    await characterChangeEffects.charactersChanged(client, { change: "createdInBook" });

    expect(staleFlags(client, keys)).toEqual([true, true, true, false]);
  });
});
