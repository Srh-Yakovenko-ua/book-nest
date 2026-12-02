import { describe, expect, it } from "vitest";

import { toGraphPersonNotices } from "./graph-person-notices";

describe("toGraphPersonNotices", () => {
  it("shows the dense map hint in map mode and keeps the other notices apart from it", () => {
    expect(
      toGraphPersonNotices({ notices: ["locked", "overBudget", "truncated"], personMode: "map" }),
    ).toEqual({ dense: true, rest: ["locked", "truncated"] });
  });

  it("hides only the dense map hint in list mode", () => {
    expect(
      toGraphPersonNotices({ notices: ["locked", "overBudget", "truncated"], personMode: "list" }),
    ).toEqual({ dense: false, rest: ["locked", "truncated"] });
  });

  it("shows no dense map hint in map mode when the graph is not over budget", () => {
    expect(toGraphPersonNotices({ notices: ["locked"], personMode: "map" })).toEqual({
      dense: false,
      rest: ["locked"],
    });
  });

  it("shows nothing in map mode when there are no notices", () => {
    expect(toGraphPersonNotices({ notices: [], personMode: "map" })).toEqual({
      dense: false,
      rest: [],
    });
  });

  it("shows nothing in list mode when the dense map hint is the only notice", () => {
    expect(toGraphPersonNotices({ notices: ["overBudget"], personMode: "list" })).toEqual({
      dense: false,
      rest: [],
    });
  });

  it("keeps the remaining notices in their original order", () => {
    expect(
      toGraphPersonNotices({
        notices: ["truncated", "overBudget", "fallbackComponents"],
        personMode: "map",
      }).rest,
    ).toEqual(["truncated", "fallbackComponents"]);
  });
});
