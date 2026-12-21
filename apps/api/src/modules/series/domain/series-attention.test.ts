import type { SeriesView } from "@app/shared";

import { describe, expect, it } from "vitest";

import { fakeOf } from "../../../test/fake.js";
import { countSeriesAttention } from "./series-attention.js";

function seriesOf(overrides: Partial<SeriesView> = {}): SeriesView {
  return fakeOf<SeriesView>({
    authors: [{ id: "author-herbert", name: "Frank Herbert" }],
    booksInSeries: 3,
    genres: ["scifi"],
    missingPartNumbers: [],
    nextBook: null,
    status: "ongoing",
    totalBooks: null,
    ...overrides,
  });
}

describe("countSeriesAttention", () => {
  it("counts a series with two reasons once in the total and once per reason", () => {
    const { counts, total } = countSeriesAttention([
      seriesOf({ missingPartNumbers: [2], status: "unknown" }),
      seriesOf(),
    ]);

    expect(total).toBe(1);
    expect(counts).toMatchObject({ missing_parts: 1, unknown_status: 1 });
  });

  it("answers an empty shelf with zeros", () => {
    const { counts, total } = countSeriesAttention([]);

    expect(total).toBe(0);
    expect(Object.values(counts).every((count) => count === 0)).toBe(true);
  });
});
