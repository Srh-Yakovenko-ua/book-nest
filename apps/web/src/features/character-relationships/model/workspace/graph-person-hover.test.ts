import { describe, expect, it } from "vitest";

import type { GraphPersonHover, GraphPersonHoverEvent } from "./graph-person-hover";

import {
  GRAPH_PERSON_HOVER,
  isGraphPersonNavigationKey,
  toGraphPersonHover,
} from "./graph-person-hover";

const ANNA = { id: "anna", kind: "character" } as const;

const BORIS = { id: "boris", kind: "character" } as const;

const PAIR = { id: "anna:boris", kind: "connection" } as const;

const OTHER_PAIR = { id: "boris:vira", kind: "connection" } as const;

const RESTING: GraphPersonHover = {
  focus: null,
  isKeyboardFocusArmed: true,
  isPointerLeaving: false,
  lineAnchorId: null,
};

const DISARMED: GraphPersonHover = { ...RESTING, isKeyboardFocusArmed: false };

function replay(events: readonly GraphPersonHoverEvent[]): GraphPersonHover {
  return events.reduce<GraphPersonHover>(
    (current, event) => toGraphPersonHover({ current, event }),
    GRAPH_PERSON_HOVER.idle,
  );
}

describe("toGraphPersonHover", () => {
  it("highlights the first keyboard focus straight from the idle state", () => {
    expect(
      toGraphPersonHover({
        current: GRAPH_PERSON_HOVER.idle,
        event: { focus: ANNA, kind: "keyboard" },
      }),
    ).toEqual({ ...RESTING, focus: ANNA });
  });

  it("drops the focus and disarms keyboard focus on clear", () => {
    expect(
      toGraphPersonHover({
        current: { ...RESTING, focus: PAIR, lineAnchorId: ANNA.id },
        event: { kind: "clear" },
      }),
    ).toEqual(DISARMED);
  });

  it("ignores a keyboard focus while keyboard focus is disarmed", () => {
    const current: GraphPersonHover = { ...DISARMED };

    expect(toGraphPersonHover({ current, event: { focus: ANNA, kind: "keyboard" } })).toBe(current);
  });

  it("ignores a keyboard blur while keyboard focus is disarmed", () => {
    const current: GraphPersonHover = { ...DISARMED };

    expect(toGraphPersonHover({ current, event: { focus: null, kind: "keyboard" } })).toBe(current);
  });

  it("moves the focus to the next keyboard target while armed", () => {
    expect(
      toGraphPersonHover({
        current: { ...RESTING, focus: ANNA },
        event: { focus: BORIS, kind: "keyboard" },
      }),
    ).toEqual({ ...RESTING, focus: BORIS });
  });

  it("drops the anchor when the keyboard moves the focus away from a pair", () => {
    expect(
      toGraphPersonHover({
        current: { ...RESTING, focus: PAIR, lineAnchorId: ANNA.id },
        event: { focus: BORIS, kind: "keyboard" },
      }),
    ).toEqual({ ...RESTING, focus: BORIS });
  });

  it("drops the focus on a keyboard blur while armed", () => {
    expect(
      toGraphPersonHover({
        current: { ...RESTING, focus: ANNA },
        event: { focus: null, kind: "keyboard" },
      }),
    ).toEqual(RESTING);
  });

  it("arms keyboard focus on a navigation key without touching the focus", () => {
    expect(
      toGraphPersonHover({
        current: { ...DISARMED, focus: PAIR },
        event: { kind: "navigation" },
      }),
    ).toEqual({ ...RESTING, focus: PAIR });
  });

  it("focuses the pointer target and arms keyboard focus", () => {
    expect(
      toGraphPersonHover({
        current: DISARMED,
        event: { focus: BORIS, kind: "pointer" },
      }),
    ).toEqual({ ...RESTING, focus: BORIS });
  });

  it("keeps the focus and marks the pointer as leaving when it leaves a node", () => {
    expect(
      toGraphPersonHover({
        current: { ...RESTING, focus: ANNA },
        event: { focus: null, kind: "pointer" },
      }),
    ).toEqual({ ...RESTING, focus: ANNA, isPointerLeaving: true });
  });

  it("arms keyboard focus without marking a leave when the pointer leaves nothing", () => {
    expect(
      toGraphPersonHover({
        current: DISARMED,
        event: { focus: null, kind: "pointer" },
      }),
    ).toEqual(RESTING);
  });

  it("returns the same state when the pointer leaves nothing while keyboard focus is armed", () => {
    const current: GraphPersonHover = { ...RESTING };

    expect(toGraphPersonHover({ current, event: { focus: null, kind: "pointer" } })).toBe(current);
  });

  it("hovers a pair from idle without a line anchor", () => {
    expect(
      toGraphPersonHover({
        current: GRAPH_PERSON_HOVER.idle,
        event: { focus: PAIR, kind: "pointer" },
      }),
    ).toEqual({ ...RESTING, focus: PAIR });
  });

  it("returns the same state when a leave settles after the pointer already re-entered", () => {
    const current: GraphPersonHover = { ...RESTING, focus: PAIR, lineAnchorId: ANNA.id };

    expect(toGraphPersonHover({ current, event: { kind: "pointerLeaveSettled" } })).toBe(current);
  });

  it("waits 160 ms before a pointer leave settles", () => {
    expect(GRAPH_PERSON_HOVER.pointerLeaveGraceMs).toBe(160);
  });
});

describe("toGraphPersonHover sequences", () => {
  it("shows no focus when a node takes keyboard focus right after a clear", () => {
    expect(replay([{ kind: "clear" }, { focus: ANNA, kind: "keyboard" }]).focus).toBeNull();
  });

  it("follows keyboard focus again once a navigation key is pressed after a clear", () => {
    expect(
      replay([{ kind: "clear" }, { kind: "navigation" }, { focus: ANNA, kind: "keyboard" }]).focus,
    ).toEqual(ANNA);
  });

  it("follows the pointer right after a clear", () => {
    expect(replay([{ kind: "clear" }, { focus: ANNA, kind: "pointer" }]).focus).toEqual(ANNA);
  });

  it("returns to idle once the leave from a node settles", () => {
    expect(
      replay([
        { focus: ANNA, kind: "pointer" },
        { focus: null, kind: "pointer" },
        { kind: "pointerLeaveSettled" },
      ]),
    ).toEqual(RESTING);
  });

  it("anchors a pair to the node the pointer crossed from", () => {
    expect(
      replay([
        { focus: ANNA, kind: "pointer" },
        { focus: null, kind: "pointer" },
        { focus: PAIR, kind: "pointer" },
      ]),
    ).toEqual({ ...RESTING, focus: PAIR, lineAnchorId: ANNA.id });
  });

  it("keeps the anchored pair when the leave from the node settles late", () => {
    const anchored = replay([
      { focus: ANNA, kind: "pointer" },
      { focus: null, kind: "pointer" },
      { focus: PAIR, kind: "pointer" },
    ]);

    const settled = toGraphPersonHover({
      current: anchored,
      event: { kind: "pointerLeaveSettled" },
    });

    expect(settled).toBe(anchored);
  });

  it("keeps the anchor while the pointer moves from one line to another", () => {
    expect(
      replay([
        { focus: ANNA, kind: "pointer" },
        { focus: PAIR, kind: "pointer" },
        { focus: null, kind: "pointer" },
        { focus: OTHER_PAIR, kind: "pointer" },
      ]),
    ).toEqual({ ...RESTING, focus: OTHER_PAIR, lineAnchorId: ANNA.id });
  });

  it("drops the anchor when the pointer moves from a line to another node", () => {
    expect(
      replay([
        { focus: ANNA, kind: "pointer" },
        { focus: PAIR, kind: "pointer" },
        { focus: BORIS, kind: "pointer" },
      ]),
    ).toEqual({ ...RESTING, focus: BORIS });
  });

  it("drops the focus at once on a keyboard blur while the pointer is leaving", () => {
    expect(
      replay([
        { focus: ANNA, kind: "pointer" },
        { focus: null, kind: "pointer" },
        { focus: null, kind: "keyboard" },
      ]),
    ).toEqual(RESTING);
  });

  it("drops the focus at once on clear while the pointer is leaving", () => {
    expect(
      replay([
        { focus: ANNA, kind: "pointer" },
        { focus: null, kind: "pointer" },
        { kind: "clear" },
      ]),
    ).toEqual(DISARMED);
  });
});

describe("isGraphPersonNavigationKey", () => {
  it.each(["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"])(
    "treats %s as a navigation key",
    (key) => {
      expect(isGraphPersonNavigationKey(key)).toBe(true);
    },
  );

  it.each(["Escape", "Enter"])("does not treat %s as a navigation key", (key) => {
    expect(isGraphPersonNavigationKey(key)).toBe(false);
  });
});
