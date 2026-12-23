import { describe, expect, it } from "vitest";

import { isPatchSaved } from "./is-patch-saved";

const RECORD = { id: "note-1", page: 12, title: null };

describe("isPatchSaved", () => {
  it("recognises a patch the record already carries", () => {
    expect(isPatchSaved({ patch: { page: 12, title: null }, record: RECORD })).toBe(true);
  });

  it("reports a patch with one value the record does not carry", () => {
    expect(isPatchSaved({ patch: { page: 13, title: null }, record: RECORD })).toBe(false);
  });

  it("tells a cleared value from a zero", () => {
    expect(isPatchSaved({ patch: { page: null }, record: { ...RECORD, page: 0 } })).toBe(false);
  });
});
