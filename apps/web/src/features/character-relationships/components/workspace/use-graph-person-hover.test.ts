import { renderHook } from "@testing-library/react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { userEvent } from "@/test-utils";

import type { GraphPersonFocus } from "../../model/workspace/graph-person-emphasis";
import type { GraphSceneSelection } from "./graph-scene-context";

import { useGraphPersonHover } from "./use-graph-person-hover";

const CHARACTER = {
  geralt: "9e9e9e9e-0000-4000-8000-000000000002",
  yennefer: "e1e1e1e1-0000-4000-8000-000000000003",
} as const;

const FOCUS = {
  geralt: { id: CHARACTER.geralt, kind: "character" },
  yennefer: { id: CHARACTER.yennefer, kind: "character" },
} as const satisfies Record<keyof typeof CHARACTER, GraphPersonFocus>;

const SELECTED_GERALT = {
  id: CHARACTER.geralt,
  kind: "character",
} as const satisfies GraphSceneSelection;

function mountHover(selection: GraphSceneSelection) {
  return renderHook((current: GraphSceneSelection) => useGraphPersonHover(current), {
    initialProps: selection,
  });
}

describe("useGraphPersonHover", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("focuses the character the pointer moves onto", () => {
    const { result } = mountHover(null);

    act(() => result.current.onFocusChange({ focus: FOCUS.geralt, kind: "pointer" }));

    expect(result.current.hover.focus).toEqual(FOCUS.geralt);
  });

  it("keeps the focus for 160 ms after the pointer leaves and then clears it", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { result } = mountHover(null);
    act(() => result.current.onFocusChange({ focus: FOCUS.geralt, kind: "pointer" }));

    act(() => result.current.onFocusChange({ focus: null, kind: "pointer" }));
    act(() => {
      vi.advanceTimersByTime(159);
    });
    expect(result.current.hover.focus).toEqual(FOCUS.geralt);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.hover.focus).toBeNull();
  });

  it("follows keyboard focus while nothing has disarmed it", () => {
    const { result } = mountHover(SELECTED_GERALT);

    act(() => result.current.onFocusChange({ focus: FOCUS.yennefer, kind: "keyboard" }));

    expect(result.current.hover.focus).toEqual(FOCUS.yennefer);
  });

  it("clears the hover and disarms keyboard focus once the selection is dropped", () => {
    const { rerender, result } = mountHover(SELECTED_GERALT);
    act(() => result.current.onFocusChange({ focus: FOCUS.geralt, kind: "pointer" }));

    rerender(null);

    expect(result.current.hover).toEqual({
      focus: null,
      isKeyboardFocusArmed: false,
      isPointerLeaving: false,
      lineAnchorId: null,
    });
  });

  it("ignores keyboard focus after the selection is dropped", () => {
    const { rerender, result } = mountHover(SELECTED_GERALT);
    rerender(null);

    act(() => result.current.onFocusChange({ focus: FOCUS.yennefer, kind: "keyboard" }));

    expect(result.current.hover.focus).toBeNull();
  });

  it.each(["{ArrowDown}", "{Tab}"])(
    "follows keyboard focus again after %s is pressed on the page",
    async (key) => {
      const { rerender, result } = mountHover(SELECTED_GERALT);
      rerender(null);

      await userEvent.keyboard(key);
      act(() => result.current.onFocusChange({ focus: FOCUS.yennefer, kind: "keyboard" }));

      expect(result.current.hover.focus).toEqual(FOCUS.yennefer);
    },
  );

  it("stays disarmed after a key that does not move between characters", async () => {
    const { rerender, result } = mountHover(SELECTED_GERALT);
    rerender(null);

    await userEvent.keyboard("{Enter}");
    act(() => result.current.onFocusChange({ focus: FOCUS.yennefer, kind: "keyboard" }));

    expect(result.current.hover.focus).toBeNull();
  });
});
