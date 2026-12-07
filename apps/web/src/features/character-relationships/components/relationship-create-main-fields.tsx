"use client";

import type { Nullable } from "@app/shared";
import type { Ref } from "react";

import type { RelationshipCreateBookContext } from "../model/relationship-book-step";
import type {
  CreateOrientation,
  RelationshipCreateDraft,
  RelationshipRolePair,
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
import type {
  RelationshipCreateDuplicate,
  RelationshipCreateExistingBlock,
} from "../model/use-relationship-create-existing";

import { RelationshipCreateBookSection } from "./relationship-create-book-section";
import { RelationshipCreateDuplicateNotice } from "./relationship-create-duplicate-notice";
import { RelationshipCreateExisting } from "./relationship-create-existing";
import { RelationshipCreateTypeFields } from "./relationship-create-type-fields";
import { RelationshipExistingActions } from "./relationship-existing-actions";
import { RelationshipParticipantFields } from "./relationship-participant-fields";
import { RelationshipRoleQuestion } from "./relationship-role-question";

type RelationshipCreateMainFieldsProps = {
  book: {
    context: RelationshipCreateBookContext;
    onChange: (bookId: Nullable<string>) => void;
  };
  control: RelationshipFormControl;
  draft: RelationshipCreateDraft;
  duplicateNotice: {
    duplicate: Nullable<RelationshipCreateDuplicate>;
    messageId: string;
    noticeRef: Ref<HTMLDivElement>;
  };
  errors: RelationshipFormErrors;
  existing: {
    block: Nullable<RelationshipCreateExistingBlock>;
    conflictActions: readonly RelationshipExistingAction[];
    onOpen: RelationshipExistingActionHandler | undefined;
    onRetryFocusLost: () => void;
  };
  participants: {
    errorRef: Ref<HTMLParagraphElement>;
    focusCharacter: Nullable<RelationshipParticipant>;
    onChange: () => void;
    onSwap: () => void;
  };
  role: {
    committedCustomName: string;
    errorId: Nullable<string>;
    groupRef: Ref<HTMLDivElement>;
    onChange: (role: CreateOrientation) => void;
    pair: Nullable<RelationshipRolePair>;
    questionId: string;
    value: Nullable<CreateOrientation>;
  };
  type: {
    actions: RelationshipTypeActions;
  };
};

export function RelationshipCreateMainFields({
  book,
  control,
  draft,
  duplicateNotice: { duplicate, messageId: duplicateMessageId, noticeRef: duplicateNoticeRef },
  errors,
  existing,
  participants,
  role,
  type,
}: RelationshipCreateMainFieldsProps) {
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
            onCustomTypeCommit={type.actions.commitCustomType}
            onCustomTypePick={type.actions.pickCustomType}
            onCustomTypeStart={type.actions.startCustomType}
            onStandardTypeChange={type.actions.selectStandardType}
            typeErrorAction={conflictAction}
          />
          <RelationshipRoleQuestion
            committedCustomName={role.committedCustomName}
            errorId={role.errorId}
            groupRef={role.groupRef}
            onRoleChange={role.onChange}
            pair={role.pair}
            questionId={role.questionId}
            role={role.value}
          />
          {duplicate === null ? null : (
            <RelationshipCreateDuplicateNotice
              {...duplicate}
              messageId={duplicateMessageId}
              onOpenExisting={existing.onOpen}
              ref={duplicateNoticeRef}
            />
          )}
          {existing.block === null ? null : (
            <RelationshipCreateExisting
              {...existing.block}
              onOpenExisting={existing.onOpen}
              onRetryFocusLost={existing.onRetryFocusLost}
            />
          )}
        </>
      )}
    </>
  );
}
