import { describe, expect, it } from "vitest";

import { facetOptionsStatus, withSelectedFacetOptions } from "./facet-options";

function fallbackLabel(value: string): string {
  return `fallback ${value}`;
}

describe("withSelectedFacetOptions", () => {
  it("appends a selected value missing from the options with a zero count when counts are known", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: true,
        fallbackLabel,
        options: [{ count: 3, label: "Paul", value: "paul" }],
        optionsComplete: true,
        selected: ["paul", "jessica"],
      }),
    ).toStrictEqual([
      { count: 3, label: "Paul", value: "paul" },
      { count: 0, label: "fallback jessica", value: "jessica" },
    ]);
  });

  it("appends a selected value missing from the options without a count when counts are unknown", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: false,
        fallbackLabel,
        options: [],
        optionsComplete: true,
        selected: ["jessica"],
      }),
    ).toStrictEqual([{ label: "fallback jessica", value: "jessica" }]);
  });

  it("strips the contextual counts when counts are unknown", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: false,
        fallbackLabel,
        options: [
          { count: 3, label: "Paul", value: "paul" },
          { count: 1, label: "Leto", value: "leto" },
        ],
        optionsComplete: true,
        selected: [],
      }),
    ).toStrictEqual([
      { label: "Paul", value: "paul" },
      { label: "Leto", value: "leto" },
    ]);
  });

  it("keeps the contextual label of a selected value already in the options", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: true,
        fallbackLabel,
        options: [{ count: 2, label: "Paul Atreides", value: "paul" }],
        optionsComplete: true,
        selected: ["paul"],
      }),
    ).toStrictEqual([{ count: 2, label: "Paul Atreides", value: "paul" }]);
  });

  it("lists a value selected twice once", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: true,
        fallbackLabel,
        options: [],
        optionsComplete: true,
        selected: ["jessica", "jessica"],
      }),
    ).toStrictEqual([{ count: 0, label: "fallback jessica", value: "jessica" }]);
  });

  it("returns the options unchanged when nothing is selected", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: true,
        fallbackLabel,
        options: [
          { count: 3, label: "Paul", value: "paul" },
          { label: "Leto", value: "leto" },
        ],
        optionsComplete: true,
        selected: [],
      }),
    ).toStrictEqual([
      { count: 3, label: "Paul", value: "paul" },
      { label: "Leto", value: "leto" },
    ]);
  });

  it("lists a value repeated in the options once", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: true,
        fallbackLabel,
        options: [
          { count: 3, label: "Paul", value: "paul" },
          { count: 1, label: "Leto", value: "leto" },
          { count: 3, label: "Paul", value: "paul" },
        ],
        optionsComplete: true,
        selected: ["paul"],
      }),
    ).toStrictEqual([
      { count: 3, label: "Paul", value: "paul" },
      { count: 1, label: "Leto", value: "leto" },
    ]);
  });

  it("keeps every selected value present when the options no longer list it", () => {
    const merged = withSelectedFacetOptions({
      countsKnown: true,
      fallbackLabel,
      options: [{ count: 3, label: "Paul", value: "paul" }],
      optionsComplete: true,
      selected: ["leto", "paul", "jessica"],
    });

    expect(merged.map((option) => option.value)).toEqual(
      expect.arrayContaining(["leto", "paul", "jessica"]),
    );
    expect(merged).toHaveLength(3);
  });

  it("labels a selected value from the current options before the stable ones and resolveLabel", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: true,
        fallbackLabel,
        options: [{ count: 2, label: "Paul Atreides", value: "paul" }],
        optionsComplete: true,
        resolveLabel: () => "Paul resolved",
        selected: ["paul"],
        stableOptions: [{ label: "Paul stable", value: "paul" }],
      }),
    ).toStrictEqual([{ count: 2, label: "Paul Atreides", value: "paul" }]);
  });

  it("labels a missing selected value from the stable options before resolveLabel", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: false,
        fallbackLabel,
        options: [],
        optionsComplete: true,
        resolveLabel: () => "Jessica resolved",
        selected: ["jessica"],
        stableOptions: [{ label: "Jessica", value: "jessica" }],
      }),
    ).toStrictEqual([{ label: "Jessica", value: "jessica" }]);
  });

  it("labels a missing selected value through resolveLabel when the stable options lack it", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: false,
        fallbackLabel,
        options: [],
        optionsComplete: true,
        resolveLabel: (value) => (value === "jessica" ? "Lady Jessica" : undefined),
        selected: ["jessica"],
        stableOptions: [{ label: "Leto", value: "leto" }],
      }),
    ).toStrictEqual([{ label: "Lady Jessica", value: "jessica" }]);
  });

  it("falls back to fallbackLabel when resolveLabel has no label for the value", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: false,
        fallbackLabel,
        options: [],
        optionsComplete: true,
        resolveLabel: () => undefined,
        selected: ["jessica"],
        stableOptions: [{ label: "Leto", value: "leto" }],
      }),
    ).toStrictEqual([{ label: "fallback jessica", value: "jessica" }]);
  });

  it("never copies a count from a stable option", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: true,
        fallbackLabel,
        options: [],
        optionsComplete: true,
        selected: ["jessica"],
        stableOptions: [{ count: 7, label: "Jessica", value: "jessica" }],
      }),
    ).toStrictEqual([{ count: 0, label: "Jessica", value: "jessica" }]);
  });

  it("carries no count on any option when counts are unknown", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: false,
        fallbackLabel,
        options: [{ count: 0, label: "Leto", value: "leto" }],
        optionsComplete: true,
        selected: ["jessica"],
        stableOptions: [{ count: 7, label: "Jessica", value: "jessica" }],
      }),
    ).toStrictEqual([
      { label: "Leto", value: "leto" },
      { label: "Jessica", value: "jessica" },
    ]);
  });

  it("keeps a zero count as zero when counts are known", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: true,
        fallbackLabel,
        options: [{ count: 0, label: "Leto", value: "leto" }],
        optionsComplete: true,
        selected: [],
      }),
    ).toStrictEqual([{ count: 0, label: "Leto", value: "leto" }]);
  });

  it("keeps the listed counts but gives a missing selected value no count when the option set is incomplete", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: true,
        fallbackLabel,
        options: [{ count: 3, label: "Paul", value: "paul" }],
        optionsComplete: false,
        selected: ["paul", "jessica"],
      }),
    ).toStrictEqual([
      { count: 3, label: "Paul", value: "paul" },
      { label: "fallback jessica", value: "jessica" },
    ]);
  });

  it("leaves a missing count missing when counts are known", () => {
    expect(
      withSelectedFacetOptions({
        countsKnown: true,
        fallbackLabel,
        options: [{ label: "Leto", value: "leto" }],
        optionsComplete: true,
        selected: ["leto"],
      }),
    ).toStrictEqual([{ label: "Leto", value: "leto" }]);
  });

  it.each([
    {
      countsKnown: true,
      expected: [
        { count: 3, label: "Paul", value: "paul" },
        { count: 0, label: "Jessica", value: "jessica" },
      ],
      options: [{ count: 3, label: "Paul", value: "paul" }],
      optionsComplete: true,
      selected: ["jessica"],
      state:
        "confirms a zero count for a missing value when the counts are known and the set is complete",
    },
    {
      countsKnown: true,
      expected: [
        { count: 3, label: "Paul", value: "paul" },
        { label: "Jessica", value: "jessica" },
      ],
      options: [{ count: 3, label: "Paul", value: "paul" }],
      optionsComplete: false,
      selected: ["jessica"],
      state: "leaves the count of a missing value unknown when the set is incomplete",
    },
    {
      countsKnown: false,
      expected: [
        { label: "Paul", value: "paul" },
        { label: "Jessica", value: "jessica" },
      ],
      options: [{ count: 3, label: "Paul", value: "paul" }],
      optionsComplete: true,
      selected: ["jessica"],
      state: "leaves every count unknown for a stale response even when the set is complete",
    },
    {
      countsKnown: true,
      expected: [{ count: 0, label: "Leto", value: "leto" }],
      options: [{ count: 0, label: "Leto", value: "leto" }],
      optionsComplete: false,
      selected: ["leto"],
      state: "keeps a zero count the server sent for a listed option when the counts are known",
    },
  ])("$state", ({ countsKnown, expected, options, optionsComplete, selected }) => {
    expect(
      withSelectedFacetOptions({
        countsKnown,
        fallbackLabel,
        options,
        optionsComplete,
        selected,
        stableOptions: [{ count: 7, label: "Jessica", value: "jessica" }],
      }),
    ).toStrictEqual(expected);
  });
});

describe("facetOptionsStatus", () => {
  it("reports a loading query as pending", () => {
    expect(facetOptionsStatus({ isError: false, isLoading: true })).toBe("pending");
  });

  it("reports a failed query as error", () => {
    expect(facetOptionsStatus({ isError: true, isLoading: false })).toBe("error");
  });

  it("reports a query that neither loads nor fails, such as a disabled one, as success", () => {
    expect(facetOptionsStatus({ isError: false, isLoading: false })).toBe("success");
  });
});
