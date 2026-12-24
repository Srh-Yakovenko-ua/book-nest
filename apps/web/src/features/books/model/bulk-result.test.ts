import { describe, expect, it } from "vitest";

import { makeBookView } from "../components/book-details.fixtures";
import { bulkAsRequested } from "./bulk-result";

const AUTUMN_LIST = {
  description: null,
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  name: "Осіннє читання",
};
const WINTER_LIST = {
  description: null,
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  name: "Зимове читання",
};

describe("bulkAsRequested", () => {
  it("recognizes a cleared ownership status only on books without one", () => {
    const isCleared = bulkAsRequested.ownership("none");

    expect(isCleared(makeBookView({ ownershipStatus: "none" }))).toBe(true);
    expect(isCleared(makeBookView({ ownershipStatus: "owned" }))).toBe(false);
  });

  it("proves a tag change only when the book carries every requested tag", () => {
    const book = makeBookView({ tags: [{ color: "sky", id: "tag-1", name: "класика" }] });

    expect(bulkAsRequested.tagged(["класика"])(book)).toBe(true);
    expect(bulkAsRequested.tagged(["класика", "подарунок"])(book)).toBe(false);
  });

  it("matches a requested tag to the stored one regardless of case and extra spaces", () => {
    const book = makeBookView({ tags: [{ color: "sky", id: "tag-1", name: "темне фентезі" }] });

    expect(bulkAsRequested.tagged(["Темне  Фентезі"])(book)).toBe(true);
  });

  it("proves a list change only when the book is in every requested list", () => {
    const book = makeBookView({ lists: [AUTUMN_LIST] });

    expect(bulkAsRequested.listed({ listIds: [AUTUMN_LIST.id], newLists: [] })(book)).toBe(true);
    expect(
      bulkAsRequested.listed({ listIds: [AUTUMN_LIST.id, WINTER_LIST.id], newLists: [] })(book),
    ).toBe(false);
  });

  it("never proves a newly created list by its name", () => {
    const book = makeBookView({ lists: [AUTUMN_LIST, WINTER_LIST] });

    expect(
      bulkAsRequested.listed({
        listIds: [AUTUMN_LIST.id],
        newLists: [{ name: WINTER_LIST.name }],
      })(book),
    ).toBe(false);
  });

  it("proves a list removal only when the book has left that list", () => {
    const isUnlisted = bulkAsRequested.unlisted(AUTUMN_LIST.id);

    expect(isUnlisted(makeBookView({ lists: [WINTER_LIST] }))).toBe(true);
    expect(isUnlisted(makeBookView({ lists: [AUTUMN_LIST, WINTER_LIST] }))).toBe(false);
  });
});
