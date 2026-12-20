import { CHARACTER_ERROR_CODES } from "@app/shared";
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bookKeys } from "@/features/books/api/book-keys";
import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import { queryClientWrapper } from "@/test-query-cache";

import {
  makeCharacterDetails,
  makeDeletionPreview,
  makeDeletionResult,
  makeUnlinkPreview,
} from "../model/characters.fixtures";
import { characterKeys } from "./character-keys";
import { useRestoreCharacter } from "./use-restore-character";
import { useSoftDeleteCharacter } from "./use-soft-delete-character";
import { useUnlinkCharacter } from "./use-unlink-character";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_BOOK_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CHARACTER_ID = "11111111-1111-4111-8111-111111111111";

const SEEDED_KEYS = {
  bookChapters: bookKeys.chapters(BOOK_ID),
  bookDetail: bookKeys.detail(BOOK_ID),
  characterSearch: characterKeys.search({}),
  otherBookChapters: bookKeys.chapters(OTHER_BOOK_ID),
} as const;

const DELETION_PREVIEW = {
  cached: makeDeletionPreview({ appearanceCount: 3, expectedImpact: "impact-1" }),
  changed: makeDeletionPreview({ appearanceCount: 5, expectedImpact: "impact-2" }),
  key: characterKeys.deletionPreview(CHARACTER_ID),
} as const;

const UNLINK_PREVIEW = {
  cached: makeUnlinkPreview({ expectedImpact: "unlink-impact-1", factCount: 7 }),
  changed: makeUnlinkPreview({ expectedImpact: "unlink-impact-2", factCount: 9 }),
  key: characterKeys.unlinkPreview({ bookId: BOOK_ID, characterId: CHARACTER_ID }),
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

describe("character mutations refresh the chapter suggestions", () => {
  it("refreshes only the chapters of the book a character was removed from", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
    const client = seededClient();
    const { result } = renderHook(() => useUnlinkCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        bookId: BOOK_ID,
        characterId: CHARACTER_ID,
        expectedImpact: "unlink-impact-fingerprint",
      }),
    );

    expect(invalidation(client)).toEqual({
      bookChapters: true,
      bookDetail: false,
      otherBookChapters: false,
    });
  });

  it("refreshes the chapters of every book after a character is deleted", async () => {
    replyWith(makeDeletionResult({ characterId: CHARACTER_ID }));
    const client = seededClient();
    const { result } = renderHook(() => useSoftDeleteCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({ characterId: CHARACTER_ID, expectedImpact: "impact-1" }),
    );

    expect(invalidation(client)).toEqual({
      bookChapters: true,
      bookDetail: false,
      otherBookChapters: true,
    });
  });

  it("refreshes the chapters of every book and the character lists after a delete fails with a 500", async () => {
    replyWith({ message: "Internal server error" }, 500);
    const client = seededClient();
    const { result } = renderHook(() => useSoftDeleteCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      expect(
        result.current.mutateAsync({ characterId: CHARACTER_ID, expectedImpact: "impact-1" }),
      ).rejects.toMatchObject({ status: 500 }),
    );

    expect(invalidation(client)).toEqual({
      bookChapters: true,
      bookDetail: false,
      otherBookChapters: true,
    });
    expect(isInvalidated(client, SEEDED_KEYS.characterSearch)).toBe(true);
  });

  it("refreshes the chapters of every book and the character lists after a delete finds the character already gone", async () => {
    replyWith({ code: CHARACTER_ERROR_CODES.notFound, message: "Character not found" }, 404);
    const client = seededClient();
    const { result } = renderHook(() => useSoftDeleteCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      expect(
        result.current.mutateAsync({ characterId: CHARACTER_ID, expectedImpact: "impact-1" }),
      ).rejects.toMatchObject({ code: CHARACTER_ERROR_CODES.notFound, status: 404 }),
    );

    expect(invalidation(client)).toEqual({
      bookChapters: true,
      bookDetail: false,
      otherBookChapters: true,
    });
    expect(isInvalidated(client, SEEDED_KEYS.characterSearch)).toBe(true);
  });

  it("refreshes nothing after a delete is rejected with a 403 ownership mismatch", async () => {
    replyWith({ code: CHARACTER_ERROR_CODES.ownershipMismatch, message: "Forbidden" }, 403);
    const client = seededClient();
    const { result } = renderHook(() => useSoftDeleteCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      expect(
        result.current.mutateAsync({ characterId: CHARACTER_ID, expectedImpact: "impact-1" }),
      ).rejects.toMatchObject({ code: CHARACTER_ERROR_CODES.ownershipMismatch, status: 403 }),
    );

    expect(invalidation(client)).toEqual({
      bookChapters: false,
      bookDetail: false,
      otherBookChapters: false,
    });
    expect(isInvalidated(client, SEEDED_KEYS.characterSearch)).toBe(false);
  });

  it("refreshes the chapters of every book after a deleted character is restored", async () => {
    replyWith(makeCharacterDetails({ id: CHARACTER_ID }));
    const client = seededClient();
    const { result } = renderHook(() => useRestoreCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() => result.current.mutateAsync({ characterId: CHARACTER_ID }));

    expect(invalidation(client)).toEqual({
      bookChapters: true,
      bookDetail: false,
      otherBookChapters: true,
    });
  });
});

describe("an impact that changed while a character delete was in flight", () => {
  it.each(SESSION_ENDINGS)(
    "leaves the cached deletion preview alone once the user $way",
    async ({ endSession }) => {
      const client = seededClient();
      client.setQueryData(DELETION_PREVIEW.key, DELETION_PREVIEW.cached);
      const { result } = renderHook(() => useSoftDeleteCharacter(), {
        wrapper: queryClientWrapper(client),
      });

      await rejectWithChangedImpact({
        beforeResponse: endSession,
        mutate: () =>
          result.current.mutateAsync({ characterId: CHARACTER_ID, expectedImpact: "impact-1" }),
        preview: DELETION_PREVIEW.changed,
      });

      expect(client.getQueryData(DELETION_PREVIEW.key)).toEqual(DELETION_PREVIEW.cached);
      expect(isInvalidated(client, DELETION_PREVIEW.key)).toBe(false);
    },
  );

  it("replaces the cached deletion preview within the same session", async () => {
    const client = seededClient();
    client.setQueryData(DELETION_PREVIEW.key, DELETION_PREVIEW.cached);
    const { result } = renderHook(() => useSoftDeleteCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await rejectWithChangedImpact({
      mutate: () =>
        result.current.mutateAsync({ characterId: CHARACTER_ID, expectedImpact: "impact-1" }),
      preview: DELETION_PREVIEW.changed,
    });

    expect(client.getQueryData(DELETION_PREVIEW.key)).toEqual(DELETION_PREVIEW.changed);
  });
});

describe("an impact that changed while a character unlink was in flight", () => {
  it.each(SESSION_ENDINGS)(
    "leaves the cached unlink preview alone once the user $way",
    async ({ endSession }) => {
      const client = seededClient();
      client.setQueryData(UNLINK_PREVIEW.key, UNLINK_PREVIEW.cached);
      const { result } = renderHook(() => useUnlinkCharacter(), {
        wrapper: queryClientWrapper(client),
      });

      await rejectWithChangedImpact({
        beforeResponse: endSession,
        mutate: () =>
          result.current.mutateAsync({
            bookId: BOOK_ID,
            characterId: CHARACTER_ID,
            expectedImpact: "unlink-impact-1",
          }),
        preview: UNLINK_PREVIEW.changed,
      });

      expect(client.getQueryData(UNLINK_PREVIEW.key)).toEqual(UNLINK_PREVIEW.cached);
      expect(isInvalidated(client, UNLINK_PREVIEW.key)).toBe(false);
    },
  );

  it("replaces the cached unlink preview within the same session", async () => {
    const client = seededClient();
    client.setQueryData(UNLINK_PREVIEW.key, UNLINK_PREVIEW.cached);
    const { result } = renderHook(() => useUnlinkCharacter(), {
      wrapper: queryClientWrapper(client),
    });

    await rejectWithChangedImpact({
      mutate: () =>
        result.current.mutateAsync({
          bookId: BOOK_ID,
          characterId: CHARACTER_ID,
          expectedImpact: "unlink-impact-1",
        }),
      preview: UNLINK_PREVIEW.changed,
    });

    expect(client.getQueryData(UNLINK_PREVIEW.key)).toEqual(UNLINK_PREVIEW.changed);
  });
});

function invalidation(client: QueryClient) {
  return {
    bookChapters: isInvalidated(client, SEEDED_KEYS.bookChapters),
    bookDetail: isInvalidated(client, SEEDED_KEYS.bookDetail),
    otherBookChapters: isInvalidated(client, SEEDED_KEYS.otherBookChapters),
  };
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

async function rejectWithChangedImpact({
  beforeResponse,
  mutate,
  preview,
}: {
  beforeResponse?: () => void;
  mutate: () => Promise<unknown>;
  preview: object;
}) {
  let release: (response: Response) => void = () => undefined;
  fetchMock.mockImplementation(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  const failure = mutate().catch((error: unknown) => error);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  beforeResponse?.();
  release(
    jsonResponse(
      { code: CHARACTER_ERROR_CODES.impactChanged, details: { preview }, message: "changed" },
      409,
    ),
  );
  expect(await act(() => failure)).toMatchObject({
    code: CHARACTER_ERROR_CODES.impactChanged,
    status: 409,
  });
}

function replyWith(body: unknown, status = 200) {
  fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(body, status)));
}

function seededClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  for (const key of Object.values(SEEDED_KEYS)) client.setQueryData(key, {});
  return client;
}

function signInAs(userId: string) {
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => userId,
    onRefreshFailed: () => undefined,
    refresh: () => Promise.resolve("token"),
  });
}
