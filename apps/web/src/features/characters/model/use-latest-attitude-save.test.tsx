import type { CharacterAttitude, Nullable } from "@app/shared";

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerAuthBridge } from "@/lib/auth-bridge";

import { useLatestAttitudeSave } from "./use-latest-attitude-save";

const session = { generation: 1 };

let answers: (() => void)[];

const save = vi.fn(
  (_attitude: Nullable<CharacterAttitude>) =>
    new Promise<void>((resolve) => {
      answers.push(resolve);
    }),
);

beforeEach(() => {
  answers = [];
  save.mockClear();
  session.generation = 1;
  registerAuthBridge({
    getAccessToken: () => "token",
    getGeneration: () => session.generation,
    getUserId: () => "reader-1",
    refresh: () => Promise.resolve("token"),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function chooseTwice() {
  const { result } = renderHook(() => useLatestAttitudeSave({ save, saved: null }));
  act(() => result.current.choose("like"));
  act(() => result.current.choose("dislike"));
  return result;
}

describe("useLatestAttitudeSave", () => {
  it("sends the latest choice after the one being saved", async () => {
    chooseTwice();
    expect(save).toHaveBeenCalledExactlyOnceWith("like");

    await act(async () => answers[0]?.());

    expect(save).toHaveBeenLastCalledWith("dislike");
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("does not send the waiting choice under the next reader's session", async () => {
    chooseTwice();

    session.generation = 2;
    await act(async () => answers[0]?.());

    expect(save).toHaveBeenCalledExactlyOnceWith("like");
  });
});
