"use client";

import type { CharacterRelationshipBookStateView, Nullable } from "@app/shared";
import type { Ref } from "react";
import type { UseFormRegister } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

import type {
  RelationshipBookDetailsSection,
  RelationshipBookDetailsSections,
} from "../model/relationship-book-details-sections";
import type {
  RelationshipFormControl,
  RelationshipFormErrors,
  RelationshipFormInput,
} from "../model/relationship-form-schema";

import { focusFirstRelationshipControl } from "../model/relationship-editor-focus";
import { RelationshipBookDetails } from "./relationship-book-details";
import { RelationshipBookDetailsPositionsSection } from "./relationship-book-details-positions-section";
import { RelationshipBookDetailsSpoilersSection } from "./relationship-book-details-spoilers-section";
import { RelationshipBookDetailsStateSection } from "./relationship-book-details-state-section";
import { RemoveRelationshipBookStateDialog } from "./remove-relationship-book-state-dialog";

type EditBookDetailsSections = {
  addEndings: () => void;
  open: RelationshipBookDetailsSections;
  openEndings: () => void;
  setSectionOpen: (section: RelationshipBookDetailsSection, open: boolean) => void;
};

type RelationshipEditBookDetailsProps = {
  book: {
    storedState: Nullable<CharacterRelationshipBookStateView>;
    title: Nullable<string>;
  };
  control: RelationshipFormControl;
  errors: RelationshipFormErrors;
  isSubmitting: boolean;
  onRemoved: (bookId: string) => void;
  register: UseFormRegister<RelationshipFormInput>;
  relationshipId: string;
  sections: EditBookDetailsSections;
  statusRef: Ref<HTMLDivElement>;
};

type StateRemoval = {
  bookId: string;
  open: boolean;
};

export function RelationshipEditBookDetails({
  book,
  control,
  errors,
  isSubmitting,
  onRemoved,
  register,
  relationshipId,
  sections,
  statusRef,
}: RelationshipEditBookDetailsProps) {
  const t = useTranslations("relationships.editor.book");
  const [removal, setRemoval] = useState<Nullable<StateRemoval>>(null);
  const detailsRef = useRef<HTMLDivElement>(null);
  const removeTriggerRef = useRef<HTMLButtonElement>(null);
  const removeNoteId = useId();
  const { storedState } = book;

  function closeRemoval() {
    setRemoval((current) => (current === null ? null : { ...current, open: false }));
  }

  function returnFocusAfterRemoval() {
    const trigger = removeTriggerRef.current;
    if (trigger !== null) {
      trigger.focus();
      return;
    }
    focusFirstRelationshipControl(detailsRef.current);
  }

  return (
    <div className="flex min-w-0 flex-col gap-3" ref={detailsRef}>
      <RelationshipBookDetails
        note={storedState === null ? t("noState") : t("detailsScope")}
        title={t("detailsTitle")}
      >
        <RelationshipBookDetailsStateSection
          control={control}
          errors={errors}
          onOpenChange={(open) => sections.setSectionOpen("state", open)}
          onStatusEnded={sections.openEndings}
          open={sections.open.state}
          register={register}
          statusRef={statusRef}
        />
        <RelationshipBookDetailsPositionsSection
          control={control}
          endingsRevealed={sections.open.endings}
          errors={errors}
          onAddEndings={sections.addEndings}
          onOpenChange={(open) => sections.setSectionOpen("positions", open)}
          open={sections.open.positions}
          register={register}
        />
        <RelationshipBookDetailsSpoilersSection
          control={control}
          errors={errors}
          onOpenChange={(open) => sections.setSectionOpen("spoilers", open)}
          open={sections.open.spoilers}
        />
      </RelationshipBookDetails>
      {storedState === null ? null : (
        <div className="flex min-w-0 flex-col items-start gap-1">
          <Button
            aria-describedby={removeNoteId}
            className="max-sm:min-h-11"
            disabled={isSubmitting}
            onClick={() => setRemoval({ bookId: storedState.bookId, open: true })}
            ref={removeTriggerRef}
            size="sm"
            type="button"
            variant="destructive"
          >
            <UiIcon name="trash" size={14} />
            {t("remove")}
          </Button>
          <p className="text-xs text-muted-foreground" id={removeNoteId}>
            {t("removeNote")}
          </p>
        </div>
      )}
      {removal === null ? null : (
        <RemoveRelationshipBookStateDialog
          bookId={removal.bookId}
          bookTitle={book.title}
          onClose={closeRemoval}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocusAfterRemoval();
          }}
          onRemoved={() => {
            onRemoved(removal.bookId);
            closeRemoval();
          }}
          open={removal.open}
          relationshipId={relationshipId}
        />
      )}
    </div>
  );
}
