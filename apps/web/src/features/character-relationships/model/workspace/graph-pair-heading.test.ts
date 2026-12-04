import { describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import uk from "@/messages/uk.json";

import { toGraphPairHeadingKey } from "./graph-pair-heading";

describe("toGraphPairHeadingKey", () => {
  it("picks the singular heading for one relationship", () => {
    expect(toGraphPairHeadingKey(1)).toBe("connection");
  });

  it.each([2, 3, 12])("picks the plural heading for %i relationships", (count) => {
    expect(toGraphPairHeadingKey(count)).toBe("connections");
  });

  it.each([
    { headings: uk.relationships.workspace.panel.person.heading, label: "uk map" },
    { headings: uk.relationships.workspace.tree.panel.heading, label: "uk tree" },
    { headings: en.relationships.workspace.panel.person.heading, label: "en map" },
    { headings: en.relationships.workspace.tree.panel.heading, label: "en tree" },
  ])("gives the $label panel distinct copy for one and several relationships", ({ headings }) => {
    const single = headings[toGraphPairHeadingKey(1)];
    const several = headings[toGraphPairHeadingKey(2)];

    expect(several).not.toBe("");
    expect(several).not.toBe(single);
  });
});
