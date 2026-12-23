import type { EditBookGuardKey, Nullable } from "@app/shared";

import { EDIT_BOOK_GUARD_KEYS } from "@app/shared";

import type { BookEditConflict } from "./book-edit-conflict";
import type { BookEditBaseline, EditableBook } from "./book-edit-patch";
import type { BookFormDraft } from "./book-form-draft";
import type { CreateBookFormValues } from "./create-book-form";

import {
  adoptEditGroups,
  bookEditBaseline,
  listChangedGuardKeys,
  pickEditGroups,
} from "./book-edit-patch";
import { bookViewToFormState } from "./book-view-to-form";

export type BookEditSession = {
  baseline: BookEditBaseline;
  book: EditableBook;
  conflict: Nullable<BookEditConflict>;
  isSaved: boolean;
};

type BookEditSelections = Pick<
  BookFormDraft,
  | "authorSelections"
  | "loanContactSelection"
  | "publisherQuery"
  | "publisherSelection"
  | "seriesSelection"
>;

type OpenedBookEdit = {
  selections: BookEditSelections;
  session: BookEditSession;
  values: CreateBookFormValues;
};

export function adoptSavedEdit({
  guardKeys,
  saved,
  session,
}: {
  guardKeys: readonly EditBookGuardKey[];
  saved: BookEditBaseline;
  session: BookEditSession;
}): BookEditSession {
  return {
    ...session,
    baseline: adoptEditGroups({ baseline: session.baseline, fresh: saved, guardKeys }),
    conflict: null,
  };
}

export function openBookEditSession({
  book,
  draft,
}: {
  book: EditableBook;
  draft: Nullable<BookFormDraft>;
}): OpenedBookEdit {
  const fresh = bookEditBaseline(book);
  const { values, ...savedState } = bookViewToFormState(book);
  const saved: BookEditSelections = {
    authorSelections: savedState.authorSelections,
    loanContactSelection: savedState.loanContactSelection,
    publisherQuery: savedState.publisherSelection?.name ?? "",
    publisherSelection: savedState.publisherSelection,
    seriesSelection: savedState.seriesSelection,
  };
  if (draft === null) {
    return {
      selections: saved,
      session: { baseline: fresh, book, conflict: null, isSaved: false },
      values,
    };
  }

  const started = draft.baseline ?? { guard: {}, values: fresh.values };
  const editedKeys = listChangedGuardKeys({
    baseline: started.values,
    current: { ...values, ...draft.values },
  });
  const isPublisherTyped = draft.publisherSelection === null && draft.publisherQuery.trim() !== "";
  const changedKeys = EDIT_BOOK_GUARD_KEYS.filter(
    (guardKey) => editedKeys.includes(guardKey) || (guardKey === "publisher" && isPublisherTyped),
  );
  const selectionsFor = (guardKey: EditBookGuardKey): BookEditSelections =>
    changedKeys.includes(guardKey) ? draft : saved;
  return {
    selections: {
      authorSelections: selectionsFor("authors").authorSelections,
      loanContactSelection: selectionsFor("ownership").loanContactSelection,
      publisherQuery: selectionsFor("publisher").publisherQuery,
      publisherSelection: selectionsFor("publisher").publisherSelection,
      seriesSelection: selectionsFor("seriesPlacement").seriesSelection,
    },
    session: rebaseBookEditSession({
      book,
      changedKeys,
      session: { baseline: started, book, conflict: null, isSaved: false },
    }),
    values: {
      ...values,
      ...pickEditGroups({ guardKeys: changedKeys, values: draft.values }),
    },
  };
}

export function rebaseBookEditSession({
  book,
  changedKeys,
  session,
}: {
  book: EditableBook;
  changedKeys: readonly EditBookGuardKey[];
  session: BookEditSession;
}): BookEditSession {
  const baseline = adoptEditGroups({
    baseline: session.baseline,
    fresh: bookEditBaseline(book),
    guardKeys: EDIT_BOOK_GUARD_KEYS.filter((guardKey) => !changedKeys.includes(guardKey)),
  });
  const reviewKeys = changedKeys.filter(
    (guardKey) =>
      baseline.guard[guardKey] === undefined || session.conflict?.guardKeys.includes(guardKey),
  );
  return {
    baseline,
    book,
    conflict:
      reviewKeys.length === 0
        ? null
        : { guardKeys: reviewKeys, review: session.conflict?.review ?? "ready" },
    isSaved: false,
  };
}

export function renewSavedGuards({
  fresh,
  guardKeys,
  session,
}: {
  fresh: BookEditBaseline;
  guardKeys: readonly EditBookGuardKey[];
  session: BookEditSession;
}): BookEditSession {
  const changedElsewhere = listChangedGuardKeys({
    baseline: session.baseline.values,
    current: fresh.values,
  });
  return {
    ...session,
    baseline: adoptEditGroups({
      baseline: session.baseline,
      fresh,
      guardKeys: guardKeys.filter((guardKey) => !changedElsewhere.includes(guardKey)),
    }),
  };
}

export function resolveBookEditConflict({
  guardKey,
  session,
}: {
  guardKey: EditBookGuardKey;
  session: BookEditSession;
}): BookEditSession {
  const { conflict } = session;
  if (conflict === null) return session;
  const guardKeys = conflict.guardKeys.filter((unresolvedKey) => unresolvedKey !== guardKey);
  return {
    ...session,
    baseline: adoptEditGroups({
      baseline: session.baseline,
      fresh: bookEditBaseline(session.book),
      guardKeys: [guardKey],
    }),
    conflict: guardKeys.length === 0 ? null : { ...conflict, guardKeys },
  };
}
