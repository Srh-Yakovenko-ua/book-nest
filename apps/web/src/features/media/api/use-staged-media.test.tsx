import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useStagedMedia } from "./use-staged-media";

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
const IDLE = { isBusy: false, isUnresolved: false };

function deletedPaths(): string[] {
  return fetchMock.mock.calls.flatMap(([input, init]) =>
    init?.method === "DELETE" ? [new URL(String(input), "http://localhost").pathname] : [],
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useStagedMedia", () => {
  it("deletes only the uploads that were never saved once the form closes", () => {
    const { result, unmount } = renderHook(useStagedMedia, { initialProps: IDLE });
    result.current.stage("replaced");
    result.current.stage("saved");
    result.current.keep("saved");
    expect(deletedPaths()).toEqual([]);

    unmount();

    expect(deletedPaths()).toEqual(["/api/media/replaced"]);
  });

  it("deletes nothing when the form closes during a save", () => {
    const { rerender, result, unmount } = renderHook(useStagedMedia, { initialProps: IDLE });
    result.current.stage("sent");
    rerender({ isBusy: true, isUnresolved: false });

    unmount();

    expect(deletedPaths()).toEqual([]);
  });

  it("never deletes an upload that a save with an unknown result may use", () => {
    const { rerender, result, unmount } = renderHook(useStagedMedia, { initialProps: IDLE });
    result.current.stage("sent");
    rerender({ isBusy: false, isUnresolved: true });
    rerender(IDLE);

    unmount();

    expect(deletedPaths()).toEqual([]);
  });
});
