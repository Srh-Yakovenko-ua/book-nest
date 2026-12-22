import { describe, expect, it } from "vitest";

import { measureWrappedOverflow } from "./use-wrapped-rows";

const box = (top: number, height = 30) => ({ height, top });

describe("measureWrappedOverflow", () => {
  it("reports nothing to collapse for two full rows", () => {
    expect(
      measureWrappedOverflow({ boxes: [box(8), box(8), box(44), box(44)], maxRows: 2 }),
    ).toBeNull();
  });

  it("keeps the items of the first two rows and the height they take", () => {
    expect(
      measureWrappedOverflow({
        boxes: [box(8), box(8), box(44, 50), box(100), box(136)],
        maxRows: 2,
      }),
    ).toEqual({ height: 86, visibleCount: 3 });
  });

  it("reports nothing for an empty list", () => {
    expect(measureWrappedOverflow({ boxes: [], maxRows: 2 })).toBeNull();
  });
});
