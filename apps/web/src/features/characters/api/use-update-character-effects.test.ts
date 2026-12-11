import { renderHook } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bookKeys } from "@/features/books/api/book-keys";
import { notesKeys } from "@/features/notes/api/notes-keys";
import { queryClientWrapper, seededClient, staleFlags } from "@/test-query-cache";

import { makeCharacterDetails } from "../model/characters.fixtures";
import { characterKeys } from "./character-keys";
import { useUpdateBookCharacter } from "./use-update-book-character";
import { useUpdateCharacter } from "./use-update-character";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CHARACTER_ID = "11111111-1111-4111-8111-111111111111";

const KEYS = {
  bookChapters: bookKeys.chapters(BOOK_ID),
  bookNotes: notesKeys.byBook(BOOK_ID),
  overview: characterKeys.overview(),
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) =>
    init?.method === "PATCH" && String(input).endsWith(`/characters/${CHARACTER_ID}`)
      ? Promise.resolve(
          new Response(JSON.stringify(makeCharacterDetails({ id: CHARACTER_ID })), {
            headers: { "Content-Type": "application/json" },
          }),
        )
      : Promise.reject(new Error(`unexpected fetch: ${String(input)}`)),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useUpdateCharacter", () => {
  it("refreshes the character views but leaves the notes fresh after a favorite toggle", async () => {
    const keys = [KEYS.overview, KEYS.bookNotes];
    const client = seededClient(keys);
    const { result } = renderHook(() => useUpdateCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({ characterId: CHARACTER_ID, input: { isFavorite: true } }),
    );

    expect(staleFlags(client, keys)).toEqual([true, false]);
  });

  it("refreshes the notes after a rename", async () => {
    const keys = [KEYS.overview, KEYS.bookNotes];
    const client = seededClient(keys);
    const { result } = renderHook(() => useUpdateCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({ characterId: CHARACTER_ID, input: { name: "Ciri" } }),
    );

    expect(staleFlags(client, keys)).toEqual([true, true]);
  });
});

describe("useUpdateBookCharacter", () => {
  it("refreshes the book's chapters but leaves the notes fresh after an attitude change", async () => {
    const keys = [KEYS.bookChapters, KEYS.bookNotes];
    const client = seededClient(keys);
    const { result } = renderHook(() => useUpdateBookCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        bookId: BOOK_ID,
        characterId: CHARACTER_ID,
        input: { attitude: "like" },
      }),
    );

    expect(staleFlags(client, keys)).toEqual([true, false]);
  });

  it("refreshes the notes after the display name in the book changes", async () => {
    const keys = [KEYS.bookChapters, KEYS.bookNotes];
    const client = seededClient(keys);
    const { result } = renderHook(() => useUpdateBookCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        bookId: BOOK_ID,
        characterId: CHARACTER_ID,
        input: { displayName: "White Wolf" },
      }),
    );

    expect(staleFlags(client, keys)).toEqual([true, true]);
  });
});
