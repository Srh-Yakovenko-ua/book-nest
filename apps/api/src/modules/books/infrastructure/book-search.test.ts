import { describe, expect, it } from "vitest";

import { buildBookSearchConditions } from "./book-search.js";

describe("buildBookSearchConditions", () => {
  it("escapes LIKE wildcards in every text condition", () => {
    const conditions = buildBookSearchConditions({ includeDedication: true, search: "100%_a" });
    const contained = JSON.stringify(conditions).match(/"contains":"[^"]*"/g) ?? [];

    expect(contained.length).toBeGreaterThan(0);
    expect(new Set(contained)).toEqual(new Set([`"contains":${JSON.stringify("100\\%\\_a")}`]));
  });

  it("leaves an ordinary term unchanged", () => {
    expect(buildBookSearchConditions({ search: "dune" })).toContainEqual({
      title: { contains: "dune", mode: "insensitive" },
    });
  });
});
