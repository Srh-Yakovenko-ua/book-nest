"use client";

import type { Nullable } from "@app/shared";
import type { UseFormReturn } from "react-hook-form";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type {
  RelationshipBookDetailsSection,
  RelationshipBookDetailsSections,
} from "./relationship-book-details-sections";
import type {
  RelationshipBookStateFormInput,
  RelationshipFormField,
  RelationshipFormInput,
  RelationshipFormValues,
} from "./relationship-form-schema";

import { BOOK_DETAILS, toBookDetailsSections } from "./relationship-book-details-sections";
import { focusFirstRelationshipControl } from "./relationship-editor-focus";

const EDIT_BOOK_SECTIONS = {
  firstEndedField: "bookState.endedChapter",
  statusField: "bookState.status",
} as const satisfies Record<string, RelationshipFormField>;

type UseRelationshipEditBookSectionsArgs = {
  form: UseFormReturn<RelationshipFormInput, unknown, RelationshipFormValues>;
  isBusy: boolean;
};

export function useRelationshipEditBookSections({
  form,
  isBusy,
}: UseRelationshipEditBookSectionsArgs) {
  const [sections, setSections] = useState<RelationshipBookDetailsSections>(() =>
    toInitialSections(form.getValues("bookState")),
  );
  const statusRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<Nullable<RelationshipFormField>>(null);

  useEffect(() => {
    const field = pendingFocusRef.current;
    if (field === null || isBusy) return;
    pendingFocusRef.current = null;
    if (field === EDIT_BOOK_SECTIONS.statusField) {
      focusFirstRelationshipControl(statusRef.current);
      return;
    }
    form.setFocus(field);
  });

  function openSections(toOpen: readonly RelationshipBookDetailsSection[]) {
    setSections((current) => {
      const next = { ...current };
      for (const section of toOpen) next[section] = true;
      return next;
    });
  }

  function showSections(toOpen: readonly RelationshipBookDetailsSection[]) {
    if (toOpen.length === 0) return;
    flushSync(() => openSections(toOpen));
  }

  return {
    addEndings: () => {
      showSections(["endings"]);
      form.setFocus(EDIT_BOOK_SECTIONS.firstEndedField);
    },
    open: sections,
    openEndings: () => openSections(["positions", "endings"]),
    openErrorSections: () => {
      const invalidFields = BOOK_DETAILS.fields.filter(
        (field) => form.getFieldState(field).error !== undefined,
      );
      showSections(toBookDetailsSections(invalidFields));
    },
    resetSections: () => setSections(toInitialSections(form.getValues("bookState"))),
    revealField: (field: RelationshipFormField) => {
      openSections(toBookDetailsSections([field]));
      pendingFocusRef.current ??= field;
    },
    setSectionOpen: (section: RelationshipBookDetailsSection, open: boolean) =>
      setSections((current) => ({ ...current, [section]: open })),
    statusRef,
  };
}

function toInitialSections(
  bookState: RelationshipBookStateFormInput,
): RelationshipBookDetailsSections {
  return { ...BOOK_DETAILS.closedSections, endings: bookState.status === "ended" };
}
