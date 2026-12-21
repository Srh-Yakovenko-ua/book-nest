import { describe, expect, it } from "vitest";

import type { EditableBook } from "./book-edit-patch";
import type { BookFormDraft } from "./book-form-draft";

import { makeBookDetailsView, makeEditGuard } from "../components/book-details.fixtures";
import { bookEditBaseline } from "./book-edit-patch";
import { openBookEditSession } from "./book-edit-session";
import { bookViewToFormState } from "./book-view-to-form";

const AUTHORS = {
  before: { id: "11111111-1111-4111-8111-111111111111", name: "Перша" },
  since: { id: "11111111-1111-4111-8111-111111111112", name: "Друга" },
} as const;

const TYPED_TITLE = "Кров ельфів";

function bookWith(author: { id: string; name: string }, version: string): EditableBook {
  return makeBookDetailsView({
    authors: [author],
    editGuard: makeEditGuard({ authors: `authors-${version}` }),
    publisher: null,
  });
}

function draftOf(book: EditableBook, changes: Partial<BookFormDraft> = {}): BookFormDraft {
  const { authorSelections, loanContactSelection, publisherSelection, seriesSelection, values } =
    bookViewToFormState(book);
  return {
    authorSelections,
    baseline: bookEditBaseline(book),
    loanContactSelection,
    locale: "en",
    publisherEdited: false,
    publisherQuery: publisherSelection?.name ?? "",
    publisherSelection,
    seriesSelection,
    values: { ...values, title: TYPED_TITLE },
    ...changes,
  };
}

describe("openBookEditSession with a draft of a book that changed since", () => {
  const before = bookWith(AUTHORS.before, "v1");
  const since = bookWith(AUTHORS.since, "v2");

  it("keeps the typed title and shows the current authors the draft never touched", () => {
    const opened = openBookEditSession({ book: since, draft: draftOf(before) });

    expect(opened.values.title).toBe(TYPED_TITLE);
    expect(opened.values.authors).toEqual([{ id: AUTHORS.since.id }]);
    expect(opened.selections.authorSelections).toEqual([{ ...AUTHORS.since, kind: "catalog" }]);
    expect(opened.session.baseline.guard.authors).toBe("authors-v2");
    expect(opened.session.conflict).toBeNull();
  });

  it("keeps a typed publisher name that was not picked yet", () => {
    const opened = openBookEditSession({
      book: since,
      draft: draftOf(before, { publisherQuery: "Vivat" }),
    });

    expect(opened.selections).toMatchObject({ publisherQuery: "Vivat", publisherSelection: null });
  });

  it("asks to review the changed fields when the draft has no baseline", () => {
    const opened = openBookEditSession({
      book: before,
      draft: draftOf(before, { baseline: null }),
    });

    expect(opened.session.conflict).toEqual({ guardKeys: ["title"], review: "ready" });
  });
});
