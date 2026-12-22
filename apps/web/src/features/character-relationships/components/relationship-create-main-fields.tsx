"use client";

import type { Nullable } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { SelectionCheck } from "@/lib/selection-check";

import { FormSectionCard } from "@/components/ui/form-section-card";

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
  errors: RelationshipFormErrors;
  existing: {
    block: Nullable<RelationshipCreateExistingBlock>;
    conflictActions: readonly RelationshipExistingAction[];
    duplicate: Nullable<RelationshipCreateDuplicate>;
    onOpen: RelationshipExistingActionHandler | undefined;
    onRetryFocusLost: () => void;
  };
  participants: {
    check: SelectionCheck;
    errorRef: Ref<HTMLParagraphElement>;
    focusCharacter: Nullable<RelationshipParticipant>;
    onChange: () => void;
    onRetryCheck: () => void;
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
  errors,
  existing,
  participants,
  role,
  type,
}: RelationshipCreateMainFieldsProps) {
  const tParticipants = useTranslations("relationships.editor.participants");
  const tType = useTranslations("relationships.editor.type");
  const conflictAction =
    existing.onOpen === undefined || existing.conflictActions.length === 0 ? null : (
      <RelationshipExistingActions
        actions={existing.conflictActions}
        onOpenExisting={existing.onOpen}
      />
    );
  const isMatchOpenedElsewhere =
    conflictAction !== null ||
    (existing.duplicate !== null && existing.duplicate.actions.length > 0);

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
          <FormSectionCard headingLevel={3} icon="users-round" title={tParticipants("legend")}>
            <RelationshipParticipantFields
              bookId={draft.bookId}
              check={participants.check}
              control={control}
              errors={errors}
              focusCharacter={participants.focusCharacter}
              onParticipantChange={participants.onChange}
              onRetryCheck={participants.onRetryCheck}
              onSwap={participants.onSwap}
              pairErrorRef={participants.errorRef}
            />
            {existing.block === null ? null : (
              <RelationshipCreateExisting
                key={[draft.source?.id ?? "", draft.target?.id ?? ""].sort().join(":")}
                {...existing.block}
                onOpenExisting={isMatchOpenedElsewhere ? undefined : existing.onOpen}
                onRetryFocusLost={existing.onRetryFocusLost}
              />
            )}
          </FormSectionCard>
          <FormSectionCard headingLevel={3} icon="link" title={tType("section")}>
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
          </FormSectionCard>
        </>
      )}
    </>
  );
}
