"use client";

import type { CharacterRelationshipDetailsView, Nullable } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { useState } from "react";
import { useWatch } from "react-hook-form";

import type {
  RelationshipBookStateFormInput,
  RelationshipFormInput,
  RelationshipFormValues,
} from "./relationship-form-schema";

import { bookStateChangedFrom } from "./relationship-book-state-changes";
import {
  findRelationshipBookState,
  relationshipBookStateDefaults,
} from "./relationship-form-input";

type BookChangeRequest = { bookId: Nullable<string>; kind: "pending" } | { kind: "idle" };

type BookDraft = Pick<RelationshipFormInput, "bookId" | "bookState">;

type UseRelationshipEditBookStateArgs = {
  form: UseFormReturn<RelationshipFormInput, unknown, RelationshipFormValues>;
  onBaselineChange: () => void;
  relationship: CharacterRelationshipDetailsView;
};

export function useRelationshipEditBookState({
  form,
  onBaselineChange,
  relationship,
}: UseRelationshipEditBookStateArgs) {
  const [removedBookIds, setRemovedBookIds] = useState<readonly string[]>([]);
  const [bookChange, setBookChange] = useState<BookChangeRequest>({ kind: "idle" });
  const [bookId, bookState] = useWatch({ control: form.control, name: ["bookId", "bookState"] });
  const relationshipAfterRemovals =
    removedBookIds.length === 0
      ? relationship
      : {
          ...relationship,
          bookStates: relationship.bookStates.filter(
            (state) => !removedBookIds.includes(state.bookId),
          ),
        };

  function toBaseline(baselineBookId: Nullable<string>): RelationshipBookStateFormInput {
    return relationshipBookStateDefaults(
      findRelationshipBookState({
        bookId: baselineBookId,
        relationship: relationshipAfterRemovals,
      }),
    );
  }

  function hasUnsavedChanges(draft: BookDraft): boolean {
    if (draft.bookId === null) return false;
    return bookStateChangedFrom({ baseline: toBaseline(draft.bookId), current: draft.bookState });
  }

  function replaceBookState(next: RelationshipBookStateFormInput) {
    form.setValue("bookState", next);
    form.clearErrors("bookState");
    onBaselineChange();
  }

  function applyBookChange(nextBookId: Nullable<string>) {
    form.setValue("bookId", nextBookId);
    form.clearErrors("bookId");
    replaceBookState(toBaseline(nextBookId));
  }

  return {
    changeDialog: {
      onCancel: () => setBookChange({ kind: "idle" }),
      onCloseAutoFocus: (event: Event) => {
        event.preventDefault();
        form.setFocus("bookId");
      },
      onConfirm: () => {
        if (bookChange.kind === "pending") applyBookChange(bookChange.bookId);
        setBookChange({ kind: "idle" });
      },
      open: bookChange.kind === "pending",
    },
    hasChanges: hasUnsavedChanges({ bookId, bookState }),
    markRemoved: (removedBookId: string) => {
      setRemovedBookIds((current) => [...current, removedBookId]);
      if (form.getValues("bookId") !== removedBookId) return;
      replaceBookState(relationshipBookStateDefaults(null));
    },
    relationshipAfterRemovals,
    requestBookChange: (nextBookId: Nullable<string>) => {
      if (nextBookId === form.getValues("bookId")) return;
      if (hasUnsavedChanges(form.getValues())) {
        setBookChange({ bookId: nextBookId, kind: "pending" });
        return;
      }
      applyBookChange(nextBookId);
    },
    storedState: findRelationshipBookState({ bookId, relationship: relationshipAfterRemovals }),
  };
}
