import type { EditBookGuardKey, UpdateBookInput } from "@app/shared";

import {
  EDIT_BOOK_GUARD_KEYS,
  EditBookGuardSchema,
  isGuardFreeBookEdit,
  resolveEditGuardKeys,
  UpdateBookInputSchema,
} from "@app/shared";
import { describe, expect, it } from "vitest";

const LIST_ID = "77777777-7777-4777-8777-777777777777";

const guardCases: { input: UpdateBookInput; keys: EditBookGuardKey[] }[] = [
  { input: {}, keys: [] },
  { input: { confirmedLosses: ["rating"] }, keys: [] },
  { input: { title: "Dune" }, keys: ["title"] },
  { input: { title: undefined }, keys: [] },
  { input: { description: null }, keys: ["description"] },
  { input: { coverMediaId: null }, keys: ["cover"] },
  { input: { publisherName: "Vivat" }, keys: ["publisher"] },
  { input: { listIds: [LIST_ID], newLists: [{ name: "Autumn" }] }, keys: ["lists"] },
  { input: { pagesCount: 320 }, keys: ["reading"] },
  { input: { confirmedLosses: [], readingStatus: "finished" }, keys: ["reading"] },
  { input: { readingProgress: { currentPage: null } }, keys: ["reading"] },
  { input: { partNumber: 2 }, keys: ["seriesPlacement"] },
  { input: { bookType: "solo" }, keys: ["seriesPlacement"] },
  { input: { ownershipStatus: "owned", purchaseInfo: {} }, keys: ["ownership"] },
  { input: { loanInfo: { note: null } }, keys: ["ownership"] },
  { input: { deliveryInfo: { note: null } }, keys: ["ownership"] },
  { input: { addToReadingQueue: false }, keys: ["queue"] },
  { input: { queuePriorityReason: null }, keys: ["queue"] },
  { input: { isFavorite: false }, keys: ["favorite"] },
  { input: { dedication: null, isFavoriteDedication: false }, keys: ["dedication"] },
  { input: { tags: [], title: "Dune" }, keys: ["title", "tags"] },
];

describe("resolveEditGuardKeys", () => {
  it.each(guardCases)("maps $input to $keys", ({ input, keys }) => {
    expect(resolveEditGuardKeys(input)).toEqual(keys);
  });

  it("ignores the expected guard itself", () => {
    expect(resolveEditGuardKeys({ expectedEdit: { title: "token" } })).toEqual([]);
  });
});

describe("isGuardFreeBookEdit", () => {
  it.each<UpdateBookInput>([
    { isFavorite: true },
    { isFavorite: false, title: undefined },
    { isFavoriteDedication: true },
  ])("lets the quick toggle %j through", (input) => {
    expect(isGuardFreeBookEdit(input)).toBe(true);
  });

  it.each<UpdateBookInput>([
    {},
    { title: "Dune" },
    { isFavorite: true, title: "Dune" },
    { isFavorite: true, isFavoriteDedication: true },
    { confirmedLosses: ["rating"], isFavorite: true },
  ])("requires a guard for %j", (input) => {
    expect(isGuardFreeBookEdit(input)).toBe(false);
  });
});

describe("edit guard schemas", () => {
  it("requires a token for every key in the details guard", () => {
    const complete = Object.fromEntries(
      EDIT_BOOK_GUARD_KEYS.map((guardKey) => [guardKey, "token"]),
    );

    expect(EditBookGuardSchema.safeParse(complete).success).toBe(true);
    expect(EditBookGuardSchema.safeParse({ ...complete, title: undefined }).success).toBe(false);
  });

  it("accepts a partial expected guard and rejects unknown keys and empty tokens", () => {
    const parse = (expectedEdit: Record<string, string>) =>
      UpdateBookInputSchema.safeParse({ expectedEdit, title: "Dune" }).success;

    expect(parse({ title: "token" })).toBe(true);
    expect(parse({ updatedAt: "token" })).toBe(false);
    expect(parse({ title: "" })).toBe(false);
    expect(parse({ title: "a".repeat(65) })).toBe(false);
  });
});
