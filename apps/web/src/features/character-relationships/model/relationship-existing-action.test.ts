import { describe, expect, it } from "vitest";

import {
  hasRelationshipBookState,
  toRelationshipExistingActions,
} from "./relationship-existing-action";
import {
  makeRelationshipBookState,
  makeRelationshipListItem,
  RELATIONSHIP_FIXTURE,
} from "./relationships.fixtures";

const {
  book: BOOK,
  relationshipId: RELATIONSHIP_ID,
  secondBook: SECOND_BOOK,
} = RELATIONSHIP_FIXTURE;

const ITEMS = {
  stateForBookInSummaries: makeRelationshipListItem({
    bookSummaries: [makeRelationshipBookState({ bookId: BOOK.id })],
    effectiveState: null,
  }),
  stateForBookOnlyAsEffective: makeRelationshipListItem({
    bookSummaries: [],
    effectiveState: makeRelationshipBookState({ bookId: BOOK.id }),
  }),
  stateForOtherBook: makeRelationshipListItem({
    bookSummaries: [makeRelationshipBookState({ bookId: SECOND_BOOK.id })],
    effectiveState: makeRelationshipBookState({ bookId: SECOND_BOOK.id }),
  }),
  withoutStates: makeRelationshipListItem({ bookSummaries: [], effectiveState: null }),
} as const;

const OPEN_DETAILS = { kind: "openDetails", relationshipId: RELATIONSHIP_ID } as const;

describe("toRelationshipExistingActions", () => {
  it("offers only to open the details for the book when the relationship already has a state there", () => {
    expect(
      toRelationshipExistingActions({
        editableBookId: BOOK.id,
        item: ITEMS.stateForBookInSummaries,
        selectedBookId: BOOK.id,
      }),
    ).toEqual([{ ...OPEN_DETAILS, bookId: BOOK.id }]);
  });

  it("also offers to add details for the book when it has no state there yet", () => {
    expect(
      toRelationshipExistingActions({
        editableBookId: BOOK.id,
        item: ITEMS.stateForOtherBook,
        selectedBookId: BOOK.id,
      }),
    ).toEqual([
      { ...OPEN_DETAILS, bookId: null },
      {
        bookId: BOOK.id,
        hasHiddenValues: false,
        kind: "addBookDetails",
        relationshipId: RELATIONSHIP_ID,
      },
    ]);
  });

  it("marks the action when the relationship holds a value hidden from the reader", () => {
    const hiddenDescription = makeRelationshipListItem({
      bookSummaries: [
        makeRelationshipBookState({
          bookId: SECOND_BOOK.id,
          description: null,
          descriptionHidden: true,
        }),
      ],
      effectiveState: null,
    });

    expect(
      toRelationshipExistingActions({
        editableBookId: BOOK.id,
        item: hiddenDescription,
        selectedBookId: BOOK.id,
      }),
    ).toContainEqual(expect.objectContaining({ hasHiddenValues: true, kind: "addBookDetails" }));
  });

  it("offers only to open the details when no book can be edited", () => {
    expect(
      toRelationshipExistingActions({
        editableBookId: null,
        item: ITEMS.withoutStates,
        selectedBookId: null,
      }),
    ).toEqual([{ ...OPEN_DETAILS, bookId: null }]);
  });

  it("counts a state found only as the effective state of the book", () => {
    expect(
      toRelationshipExistingActions({
        editableBookId: BOOK.id,
        item: ITEMS.stateForBookOnlyAsEffective,
        selectedBookId: BOOK.id,
      }),
    ).toEqual([{ ...OPEN_DETAILS, bookId: BOOK.id }]);
  });

  it("opens the details for the selected book when it has a state there and cannot be edited", () => {
    expect(
      toRelationshipExistingActions({
        editableBookId: null,
        item: ITEMS.stateForOtherBook,
        selectedBookId: SECOND_BOOK.id,
      }),
    ).toEqual([{ ...OPEN_DETAILS, bookId: SECOND_BOOK.id }]);
  });
});

describe("hasRelationshipBookState", () => {
  it.each([
    { expected: true, item: ITEMS.stateForBookInSummaries, name: "a state among the summaries" },
    { expected: true, item: ITEMS.stateForBookOnlyAsEffective, name: "only the effective state" },
    { expected: false, item: ITEMS.stateForOtherBook, name: "states of another book only" },
    { expected: false, item: ITEMS.withoutStates, name: "no state at all" },
  ])("answers $expected for $name", ({ expected, item }) => {
    expect(hasRelationshipBookState({ bookId: BOOK.id, item })).toBe(expected);
  });
});
