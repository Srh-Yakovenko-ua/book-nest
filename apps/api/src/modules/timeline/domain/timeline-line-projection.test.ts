import { describe, expect, it } from "vitest";

import { exposedLineIds, projectTimelineLines } from "./timeline-line-projection.js";

const LINES = {
  clear: { hasHiddenEvents: false, id: "line-clear", position: 2048 },
  first: { hasHiddenEvents: false, id: "line-first", position: 1024 },
  hiddenA: { hasHiddenEvents: true, id: "line-hidden-a", position: 4096 },
  hiddenB: { hasHiddenEvents: true, id: "line-hidden-b", position: 4096 },
} as const;

describe("projectTimelineLines", () => {
  it("numbers slots from one by position, breaking position ties by id", () => {
    const projection = projectTimelineLines({
      lines: [LINES.hiddenB, LINES.clear, LINES.hiddenA, LINES.first],
      reveal: { kind: "none" },
    });

    expect([...projection].map(([lineId, presentation]) => [lineId, presentation.slot])).toEqual([
      ["line-first", 1],
      ["line-clear", 2],
      ["line-hidden-a", 3],
      ["line-hidden-b", 4],
    ]);
  });

  it("exposes a line without hidden events and keeps a line with hidden events neutral", () => {
    const projection = projectTimelineLines({
      lines: [LINES.clear, LINES.hiddenA],
      reveal: { kind: "none" },
    });

    expect(projection.get("line-clear")?.exposed).toBe(true);
    expect(projection.get("line-hidden-a")?.exposed).toBe(false);
  });

  it("exposes every line when the whole book is revealed", () => {
    const projection = projectTimelineLines({
      lines: [LINES.clear, LINES.hiddenA, LINES.hiddenB],
      reveal: { kind: "all" },
    });

    expect(exposedLineIds(projection)).toEqual(["line-clear", "line-hidden-a", "line-hidden-b"]);
  });

  it("exposes only the revealed line among lines with hidden events", () => {
    const projection = projectTimelineLines({
      lines: [LINES.clear, LINES.hiddenA, LINES.hiddenB],
      reveal: { kind: "line", timelineId: "line-hidden-b" },
    });

    expect(exposedLineIds(projection)).toEqual(["line-clear", "line-hidden-b"]);
  });

  it("keeps slots stable whichever line is revealed", () => {
    const hidden = projectTimelineLines({
      lines: [LINES.hiddenA, LINES.clear],
      reveal: { kind: "none" },
    });
    const revealed = projectTimelineLines({
      lines: [LINES.hiddenA, LINES.clear],
      reveal: { kind: "line", timelineId: "line-hidden-a" },
    });

    expect(revealed.get("line-hidden-a")?.slot).toBe(2);
    expect(hidden.get("line-hidden-a")?.slot).toBe(2);
  });
});
