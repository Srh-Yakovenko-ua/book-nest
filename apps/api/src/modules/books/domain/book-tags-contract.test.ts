import {
  BOOK_TAGS_MAX,
  BulkTagsInputSchema,
  CreateBookInputSchema,
  UpdateBookInputSchema,
} from "@app/shared";
import { describe, expect, it } from "vitest";

import { resolveBookTagsAddition, resolveBookTagsReplacement } from "./book-tag-limit.js";

const BOOK_ID = "22222222-2222-4222-8222-222222222222";

function acceptsBulk(tags: string[]): boolean {
  return BulkTagsInputSchema.safeParse({ bookIds: [BOOK_ID], tags }).success;
}

function acceptsCreate(tags: string[]): boolean {
  return CreateBookInputSchema.safeParse({
    authors: [{ name: "Frank Herbert" }],
    tags,
    title: "Dune",
  }).success;
}

function acceptsUpdate(tags: string[]): boolean {
  return UpdateBookInputSchema.safeParse({ tags }).success;
}

function tagNames(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `tag ${index + 1}`);
}

describe("book tag request schemas", () => {
  it("limits a book to fifteen tags", () => {
    expect(BOOK_TAGS_MAX).toBe(15);
  });

  it.each([
    { accepts: acceptsCreate, label: "create" },
    { accepts: acceptsBulk, label: "bulk" },
  ])("$label accepts 15 tags and rejects 16", ({ accepts }) => {
    expect(accepts(tagNames(15))).toBe(true);
    expect(accepts(tagNames(16))).toBe(false);
  });

  it("lets an update carry a legacy set above the limit", () => {
    expect(acceptsUpdate(tagNames(20))).toBe(true);
  });

  it.each([
    { accepts: acceptsCreate, label: "create" },
    { accepts: acceptsBulk, label: "bulk" },
    { accepts: acceptsUpdate, label: "update" },
  ])("$label rejects normalized duplicates and invalid names", ({ accepts }) => {
    expect(accepts(["Dark  Academia", "dark academia"])).toBe(false);
    expect(accepts(["<b>"])).toBe(false);
  });
});

describe("resolveBookTagsReplacement", () => {
  it.each([
    { current: 0, expected: "replace", requested: tagNames(15) },
    { current: 0, expected: "limit_exceeded", requested: tagNames(16) },
    { current: 20, expected: "replace", requested: tagNames(19) },
    { current: 20, expected: "replace", requested: [] },
    { current: 20, expected: "replace", requested: ["brand new"] },
    { current: 20, expected: "unchanged", requested: tagNames(20) },
    { current: 20, expected: "limit_exceeded", requested: [...tagNames(15), "brand new"] },
  ])("$current current tags give $expected", ({ current, expected, requested }) => {
    expect(
      resolveBookTagsReplacement({
        currentNames: new Set(tagNames(current)),
        requestedNames: new Set(requested),
      }),
    ).toBe(expected);
  });
});

describe("resolveBookTagsAddition", () => {
  it.each([
    { current: 14, expected: { kind: "not_eligible" }, requested: ["one", "two"] },
    {
      current: 13,
      expected: { kind: "add", missingNames: ["one", "two"] },
      requested: ["one", "two"],
    },
    { current: 14, expected: { kind: "add", missingNames: ["one"] }, requested: ["tag 1", "one"] },
    { current: 20, expected: { kind: "already_set" }, requested: ["tag 1", "tag 20"] },
    { current: 20, expected: { kind: "not_eligible" }, requested: ["tag 1", "one"] },
  ])("$current current tags plus $requested give $expected.kind", (testCase) => {
    expect(
      resolveBookTagsAddition({
        currentNames: new Set(tagNames(testCase.current)),
        requestedNames: new Set(testCase.requested),
      }),
    ).toEqual(testCase.expected);
  });
});
