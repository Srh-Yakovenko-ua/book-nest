"use client";

import type { Nullable } from "@app/shared";
import type { Ref } from "react";

import type { RelationshipCreateBookContext } from "../model/relationship-book-step";
import type {
  CreateOrientation,
  RelationshipCreateDraft,
  RelationshipCreateSemantics,
} from "../model/relationship-create-semantics";
import type { RelationshipTypeActions } from "../model/relationship-create-type-actions";
import type {
  RelationshipExistingAction,
  RelationshipExistingActionHandler,
} from "../model/relationship-existing-action";
import type {
  RelationshipFormControl,
  RelationshipFormErrors,
  RelationshipParticipant,
} from "../model/relationship-form-schema";
import type { RelationshipCreateExistingBlock } from "../model/use-relationship-create-existing";

import { resolveRelationshipDirectionality } from "../model/relationship-form-input";
import { RelationshipCreateBookSection } from "./relationship-create-book-section";
import { RelationshipCreateExisting } from "./relationship-create-existing";
import { RelationshipCreateTypeFields } from "./relationship-create-type-fields";
import { RelationshipExistingActions } from "./relationship-existing-actions";
import { RelationshipOrientationField } from "./relationship-orientation-field";
import { RelationshipParticipantFields } from "./relationship-participant-fields";
import { RelationshipPreview } from "./relationship-preview";

type RelationshipCreateMainFieldsProps = {
  book: {
    context: RelationshipCreateBookContext;
    onChange: (bookId: Nullable<string>) => void;
  };
  control: RelationshipFormControl;
  draft: RelationshipCreateDraft;
  errors: RelationshipFormErrors;
  existing: {
    block: Nullable<RelationshipCreateExistingBlock>;
    conflictActions: readonly RelationshipExistingAction[];
    onOpen: RelationshipExistingActionHandler | undefined;
  };
  orientation: {
    onChange: (orientation: CreateOrientation) => void;
    value: CreateOrientation;
  };
  participants: {
    errorRef: Ref<HTMLParagraphElement>;
    focusCharacter: Nullable<RelationshipParticipant>;
    onChange: () => void;
    onSwap: () => void;
  };
  preview: {
    announced: Nullable<RelationshipCreateSemantics>;
    current: Nullable<RelationshipCreateSemantics>;
  };
  type: {
    actions: RelationshipTypeActions;
    onCustomTypeCommit: (name: string) => void;
  };
};

export function RelationshipCreateMainFields({
  book,
  control,
  draft,
  errors,
  existing,
  orientation,
  participants,
  preview,
  type,
}: RelationshipCreateMainFieldsProps) {
  const { customType, source, target } = draft;
  const directionality = resolveRelationshipDirectionality(draft);
  const orientationPair =
    draft.type !== null && source !== null && target !== null && source.id !== target.id
      ? { customType, directionality, participantA: source, participantB: target, type: draft.type }
      : null;
  const conflictAction =
    existing.onOpen === undefined || existing.conflictActions.length === 0 ? null : (
      <RelationshipExistingActions
        actions={existing.conflictActions}
        onOpenExisting={existing.onOpen}
      />
    );

  return (
    <>
      <RelationshipCreateBookSection
        context={book.context}
        control={control}
        error={errors.bookId}
        onBookChange={book.onChange}
      />
      {book.context.kind === "blocked" ? null : (
        <>
          <RelationshipParticipantFields
            bookId={draft.bookId}
            control={control}
            errors={errors}
            focusCharacter={participants.focusCharacter}
            onParticipantChange={participants.onChange}
            onSwap={participants.onSwap}
            pairErrorRef={participants.errorRef}
          />
          <RelationshipCreateTypeFields
            control={control}
            errors={errors}
            onCustomDirectionalityChange={type.actions.changeCustomDirectionality}
            onCustomTypeCommit={type.onCustomTypeCommit}
            onCustomTypePick={type.actions.pickCustomType}
            onCustomTypeStart={type.actions.startCustomType}
            onStandardTypeChange={type.actions.selectStandardType}
            typeErrorAction={conflictAction}
          />
          {orientationPair === null ? null : (
            <RelationshipOrientationField
              {...orientationPair}
              onOrientationChange={orientation.onChange}
              orientation={orientation.value}
            />
          )}
          <RelationshipPreview announcedSemantics={preview.announced} semantics={preview.current} />
          {existing.block === null ? null : (
            <RelationshipCreateExisting {...existing.block} onOpenExisting={existing.onOpen} />
          )}
        </>
      )}
    </>
  );
}
