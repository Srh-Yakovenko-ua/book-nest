import type { CharacterExploreSummaryView } from "@app/shared";
import type { QueryKey } from "@tanstack/react-query";

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { relationshipKeys } from "@/features/character-relationships/api/relationship-keys";
import { characterKeys } from "@/features/characters/api/character-keys";
import { useCharacterExploreSummary } from "@/features/characters/api/use-character-explore-summary";
import { makeCharacterBookExploreSummary } from "@/features/characters/model/characters.fixtures";
import { queryClientWrapper, seededClient } from "@/test-query-cache";
import { createTestQueryClient } from "@/test-utils";

import { makeBookView } from "../components/book-details.fixtures";
import { useBulkReadingStatus } from "./use-book-actions";
import { useChangeReadingStatus, useUpdateReadingProgress } from "./use-reading-progress";
import { useStartReadingFromQueue } from "./use-reading-queue";
import { useUpdateBook } from "./use-update-book";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const READER_GATED_KEYS: readonly QueryKey[] = [
  characterKeys.exploreSummary("char-1"),
  characterKeys.bookSummary(BOOK_ID, { contextBookId: BOOK_ID }),
  relationshipKeys.graphScope,
];

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

async function cachedAfter({
  reply,
  useSave,
}: {
  reply: unknown;
  useSave: () => () => Promise<unknown>;
}): Promise<unknown[]> {
  fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(reply)));
  const client = seededClient(READER_GATED_KEYS);
  const { result } = renderHook(() => useSave(), { wrapper: queryClientWrapper(client) });

  await act(() => result.current());

  return READER_GATED_KEYS.map((key) => client.getQueryData(key));
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
}

function summaryWith(factsCount: number): CharacterExploreSummaryView {
  return {
    books: [makeCharacterBookExploreSummary({ bookId: BOOK_ID, factsCount })],
    characterId: "char-1",
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("changes of the reading position drop what the old position showed", () => {
  const DROPPED = [undefined, undefined, undefined];
  const KEPT = [{}, {}, {}];

  it("drops it after a reading status change", async () => {
    const cached = await cachedAfter({
      reply: makeBookView({ id: BOOK_ID }),
      useSave: () => {
        const { mutateAsync } = useChangeReadingStatus();
        return () => mutateAsync({ id: BOOK_ID, payload: { status: "not_started" } });
      },
    });

    expect(cached).toEqual(DROPPED);
  });

  it("drops it after a progress update", async () => {
    const cached = await cachedAfter({
      reply: makeBookView({ id: BOOK_ID }),
      useSave: () => {
        const { mutateAsync } = useUpdateReadingProgress();
        return () => mutateAsync({ id: BOOK_ID, payload: { currentPage: 10 } });
      },
    });

    expect(cached).toEqual(DROPPED);
  });

  it("drops it after a bulk reading status change", async () => {
    const cached = await cachedAfter({
      reply: { affected: 1 },
      useSave: () => {
        const { mutateAsync } = useBulkReadingStatus();
        return () => mutateAsync({ bookIds: [BOOK_ID], readingStatus: "not_started" });
      },
    });

    expect(cached).toEqual(DROPPED);
  });

  it("drops it after a book edit that carries the reading status", async () => {
    const cached = await cachedAfter({
      reply: makeBookView({ id: BOOK_ID }),
      useSave: () => {
        const { mutateAsync } = useUpdateBook(BOOK_ID);
        return () =>
          mutateAsync({ expectedEdit: { reading: "reading-v1" }, readingStatus: "not_started" });
      },
    });

    expect(cached).toEqual(DROPPED);
  });

  it("drops it after a book edit that carries only the progress", async () => {
    const cached = await cachedAfter({
      reply: makeBookView({ id: BOOK_ID }),
      useSave: () => {
        const { mutateAsync } = useUpdateBook(BOOK_ID);
        return () =>
          mutateAsync({
            expectedEdit: { reading: "reading-v1" },
            readingProgress: { currentPage: 10 },
          });
      },
    });

    expect(cached).toEqual(DROPPED);
  });

  it("drops it after a book is started from the reading queue", async () => {
    const cached = await cachedAfter({
      reply: { count: 0, items: [], totalCount: 0, totalPagesCount: 0 },
      useSave: () => {
        const { mutateAsync } = useStartReadingFromQueue();
        return () => mutateAsync({ bookId: BOOK_ID, removeFromQueue: true });
      },
    });

    expect(cached).toEqual(DROPPED);
  });

  it("keeps it after a book edit that leaves the reading position alone", async () => {
    const cached = await cachedAfter({
      reply: makeBookView({ id: BOOK_ID }),
      useSave: () => {
        const { mutateAsync } = useUpdateBook(BOOK_ID);
        return () => mutateAsync({ expectedEdit: { genres: "genres-v1" }, genres: ["fantasy"] });
      },
    });

    expect(cached).toEqual(KEPT);
  });
});

describe("an explore summary still loading when the reading position goes back", () => {
  it("is asked for again and ignores the late answer for the old position", async () => {
    const seenAtOldPosition = summaryWith(5);
    const seenAtNewPosition = summaryWith(1);
    let answerForOldPosition: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation((input) =>
      Promise.resolve(
        jsonResponse(
          String(input).includes("/explore-summary")
            ? seenAtNewPosition
            : makeBookView({ id: BOOK_ID }),
        ),
      ),
    );
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        answerForOldPosition = resolve;
      }),
    );
    const { result } = renderHook(
      () => ({
        progress: useUpdateReadingProgress(),
        summary: useCharacterExploreSummary({ characterId: "char-1" }),
      }),
      { wrapper: queryClientWrapper(createTestQueryClient()) },
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    await act(() =>
      result.current.progress.mutateAsync({ id: BOOK_ID, payload: { currentPage: 10 } }),
    );
    await waitFor(() => expect(result.current.summary.data).toEqual(seenAtNewPosition));
    await act(async () => {
      answerForOldPosition(jsonResponse(seenAtOldPosition));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(result.current.summary.data).toEqual(seenAtNewPosition);
  });
});
