import { describe, expect, it } from "vitest";

import { toGraphTreeEmphasis } from "./graph-tree-emphasis";

const CONNECTION = {
  aryaJon: { id: "arya-jon", sourceId: "arya", targetId: "jon" },
  nedArya: { id: "ned-arya", sourceId: "ned", targetId: "arya" },
} as const;

const CONNECTIONS = [CONNECTION.nedArya, CONNECTION.aryaJon];

describe("toGraphTreeEmphasis", () => {
  it("pins the selected line with both of its endpoints", () => {
    expect(
      toGraphTreeEmphasis({
        connections: CONNECTIONS,
        hoveredId: null,
        selection: { id: "arya-jon", kind: "connection" },
      }),
    ).toEqual({
      characterIds: new Set(["arya", "jon"]),
      connectionId: "arya-jon",
      isPinned: true,
    });
  });

  it("keeps the pinned line when another line is hovered", () => {
    expect(
      toGraphTreeEmphasis({
        connections: CONNECTIONS,
        hoveredId: "ned-arya",
        selection: { id: "arya-jon", kind: "connection" },
      }),
    ).toEqual({
      characterIds: new Set(["arya", "jon"]),
      connectionId: "arya-jon",
      isPinned: true,
    });
  });

  it("emphasises the hovered line without pinning it when nothing is selected", () => {
    expect(
      toGraphTreeEmphasis({
        connections: CONNECTIONS,
        hoveredId: "arya-jon",
        selection: null,
      }),
    ).toEqual({
      characterIds: new Set(["arya", "jon"]),
      connectionId: "arya-jon",
      isPinned: false,
    });
  });

  it("still emphasises the hovered line while a character is selected", () => {
    expect(
      toGraphTreeEmphasis({
        connections: CONNECTIONS,
        hoveredId: "ned-arya",
        selection: { id: "jon", kind: "character" },
      }),
    ).toEqual({
      characterIds: new Set(["arya", "ned"]),
      connectionId: "ned-arya",
      isPinned: false,
    });
  });

  it("pins no line for a character selection that shares a line id", () => {
    expect(
      toGraphTreeEmphasis({
        connections: CONNECTIONS,
        hoveredId: null,
        selection: { id: "ned-arya", kind: "character" },
      }),
    ).toBeNull();
  });

  it("returns null with no selection and no hover", () => {
    expect(
      toGraphTreeEmphasis({
        connections: CONNECTIONS,
        hoveredId: null,
        selection: null,
      }),
    ).toBeNull();
  });

  it("returns null for a selected line that is no longer shown", () => {
    expect(
      toGraphTreeEmphasis({
        connections: CONNECTIONS,
        hoveredId: null,
        selection: { id: "ned-jon", kind: "connection" },
      }),
    ).toBeNull();
  });

  it("returns null for a hovered line that is no longer shown", () => {
    expect(
      toGraphTreeEmphasis({
        connections: CONNECTIONS,
        hoveredId: "ned-jon",
        selection: null,
      }),
    ).toBeNull();
  });

  it("falls back to the hovered line when the selected line is no longer shown", () => {
    expect(
      toGraphTreeEmphasis({
        connections: CONNECTIONS,
        hoveredId: "ned-arya",
        selection: { id: "ned-jon", kind: "connection" },
      }),
    ).toEqual({
      characterIds: new Set(["arya", "ned"]),
      connectionId: "ned-arya",
      isPinned: false,
    });
  });
});
