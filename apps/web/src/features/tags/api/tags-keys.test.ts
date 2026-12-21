import { describe, expect, it } from "vitest";

import { tagsKeys } from "./tags-keys";

const TAG = {
  first: "0b7e8f3a-5c2d-4e1f-9a6b-1c2d3e4f5a6b",
  second: "7d9c2e41-3b8a-4f6c-8e2d-5a1b9c0d7e3f",
} as const;

describe("tagsKeys.selected", () => {
  it("gives the same key to the same tags in any order and with repeats", () => {
    expect(tagsKeys.selected([TAG.second, TAG.first, TAG.second])).toEqual(
      tagsKeys.selected([TAG.first, TAG.second]),
    );
  });

  it("leaves the caller's ids untouched", () => {
    const ids = [TAG.second, TAG.first];

    tagsKeys.selected(ids);

    expect(ids).toEqual([TAG.second, TAG.first]);
  });
});
