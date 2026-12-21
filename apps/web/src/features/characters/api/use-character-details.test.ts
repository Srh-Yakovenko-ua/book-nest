import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryClientWrapper } from "@/test-query-cache";
import { createTestQueryClient, waitFor } from "@/test-utils";

import { makeCharacterDetails } from "../model/characters.fixtures";
import { useCharacterDetails } from "./use-character-details";

type DetailsArgs = Parameters<typeof useCharacterDetails>[0];

const SHOWN: DetailsArgs = {
  characterId: "char-1",
  contextBookId: "book-1",
  keepsPreviousData: true,
  revealFieldIds: ["description"],
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  const answers = [
    new Response(JSON.stringify(makeCharacterDetails({ id: "char-1", name: "Ґеральт" })), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    }),
  ];
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => {
    if (!String(input).includes("/api/characters/")) {
      return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
    }
    const answer = answers.shift();
    return answer === undefined ? new Promise<Response>(() => undefined) : Promise.resolve(answer);
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useCharacterDetails placeholder", () => {
  it.each<{ expected: string | undefined; name: string; next: DetailsArgs }>([
    {
      expected: "Ґеральт",
      name: "keeps the shown profile while one more field is revealed",
      next: { ...SHOWN, revealFieldIds: ["description", "status"] },
    },
    {
      expected: undefined,
      name: "shows no profile while a revealed field is concealed again",
      next: { ...SHOWN, revealFieldIds: [] },
    },
    {
      expected: undefined,
      name: "shows no profile while another book context loads",
      next: { ...SHOWN, contextBookId: "book-2" },
    },
    {
      expected: undefined,
      name: "shows no profile while the profile without a book context loads",
      next: { ...SHOWN, contextBookId: undefined },
    },
    {
      expected: undefined,
      name: "shows no profile while another character loads",
      next: { ...SHOWN, characterId: "char-2" },
    },
    {
      expected: undefined,
      name: "shows no profile on a reveal when the caller does not keep previous data",
      next: { ...SHOWN, keepsPreviousData: false, revealFieldIds: ["description", "status"] },
    },
  ])("$name", async ({ expected, next }) => {
    const { rerender, result } = renderHook((args: DetailsArgs) => useCharacterDetails(args), {
      initialProps: SHOWN,
      wrapper: queryClientWrapper(createTestQueryClient()),
    });
    await waitFor(() => expect(result.current.data?.name).toBe("Ґеральт"));

    rerender(next);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(result.current.data?.name).toBe(expected);
  });
});

describe("useCharacterDetails masked fallback", () => {
  it("shows the masked fallback, not nothing, while a narrower reveal set loads", async () => {
    const maskedFallback = makeCharacterDetails({ id: "char-1", name: "Ґеральт (захищено)" });
    const { rerender, result } = renderHook((args: DetailsArgs) => useCharacterDetails(args), {
      initialProps: { ...SHOWN, maskedFallback },
      wrapper: queryClientWrapper(createTestQueryClient()),
    });
    await waitFor(() => expect(result.current.data?.name).toBe("Ґеральт"));

    rerender({ ...SHOWN, maskedFallback, revealFieldIds: [] });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(result.current.data?.name).toBe("Ґеральт (захищено)");
    expect(result.current.isPlaceholderData).toBe(true);
  });
});
