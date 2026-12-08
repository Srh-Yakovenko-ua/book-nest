"use client";

import type { Nullable } from "@app/shared";

import { collapseSpaces } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { RelationshipDetailsOpener } from "../model/relationship-adapter";
import type {
  RelationshipAuthoringSubject,
  RelationshipDraftState,
} from "../model/relationship-authoring";
import type { CreateOrientation } from "../model/relationship-create-semantics";
import type {
  RelationshipExistingActionHandler,
  RelationshipExistingNavigationHandler,
} from "../model/relationship-existing-action";
import type {
  RelationshipFormInput,
  RelationshipFormValues,
} from "../model/relationship-form-schema";

import { useCreateRelationship } from "../api/use-create-relationship";
import {
  resolveRelationshipCreateBookContext,
  toRelationshipCreateInitialBookId,
} from "../model/relationship-book-step";
import {
  invertCreateOrientation,
  toCreateRelationshipRequest,
  toEffectiveCreateEdgeSignature,
  toRelationshipCreateEdge,
  toRelationshipCreateSemantics,
  toRelationshipRolePair,
} from "../model/relationship-create-semantics";
import { createRelationshipTypeActions } from "../model/relationship-create-type-actions";
import {
  relationshipCreateDefaults,
  resolveRelationshipDirectionality,
} from "../model/relationship-form-input";
import { buildRelationshipFormSchema } from "../model/relationship-form-schema";
import { focusedElementOutside } from "../model/relationship-return-focus";
import { toRelationshipRuleVerdict } from "../model/relationship-rule-findings";
import { isRelationshipDuplicateError } from "../model/relationship-save-error";
import { useRelationshipCreateBookChange } from "../model/use-relationship-create-book-change";
import { useRelationshipCreateExisting } from "../model/use-relationship-create-existing";
import { useRelationshipCreateFlow } from "../model/use-relationship-create-flow";
import { useRelationshipCreateSubmitGate } from "../model/use-relationship-create-submit-gate";
import { useRelationshipCreateTypeLabel } from "../model/use-relationship-create-type-label";
import { useRelationshipFormMessages } from "../model/use-relationship-form-messages";
import { useRelationshipRuleFindings } from "../model/use-relationship-rule-findings";
import { RelationshipBookChangeDialog } from "./relationship-book-change-dialog";
import { RelationshipCreateDuplicateNotice } from "./relationship-create-duplicate-notice";
import { RelationshipCreateFooter } from "./relationship-create-footer";
import { RelationshipCreateMainFields } from "./relationship-create-main-fields";
import { RelationshipCreatePositionsSection } from "./relationship-create-positions-section";
import { RelationshipCreateSpoilersSection } from "./relationship-create-spoilers-section";
import { RelationshipCreateStateSection } from "./relationship-create-state-section";
import { RelationshipFormRootError } from "./relationship-form-root-error";
import { RelationshipRuleNotice } from "./relationship-rule-notice";
import { RelationshipRuleStatus } from "./relationship-rule-status";

type RelationshipCreateFormProps = {
  onCancel: () => void;
  onDraftChange: (draft: RelationshipDraftState) => void;
  onOpenDetails?: RelationshipDetailsOpener;
  onOpenExisting?: RelationshipExistingNavigationHandler;
  onSaved: () => void;
  subject: RelationshipAuthoringSubject;
};

export function RelationshipCreateForm({
  onCancel,
  onDraftChange,
  onOpenDetails,
  onOpenExisting,
  onSaved,
  subject,
}: RelationshipCreateFormProps) {
  const tToast = useTranslations("relationships.toast");
  const tDetails = useTranslations("relationships.editor.details");
  const tRules = useTranslations("relationships.editor.rules");
  const messages = useRelationshipFormMessages();
  const createRelationship = useCreateRelationship();
  const toTypeLabel = useRelationshipCreateTypeLabel();
  const bookContext = resolveRelationshipCreateBookContext(subject);
  const [role, setRole] = useState<Nullable<CreateOrientation>>(null);
  const [committedCustomName, setCommittedCustomName] = useState("");

  const form = useForm<RelationshipFormInput, unknown, RelationshipFormValues>({
    defaultValues: relationshipCreateDefaults({
      bookId: toRelationshipCreateInitialBookId(bookContext),
      focusCharacter: subject.focusCharacter,
    }),
    mode: "onChange",
    resolver: (values, context, options) =>
      zodResolver(
        buildRelationshipFormSchema({
          messages,
          rules: { book: "required", participants: "required" },
        }),
      )({ ...values, customType: collapseSpaces(values.customType) }, context, options),
    shouldFocusError: false,
  });
  const {
    clearErrors,
    control,
    formState: { dirtyFields, errors, isDirty, isSubmitting },
    getValues,
    handleSubmit,
    register,
    setValue,
  } = form;
  const [source, target, type, customType, directionality, bookId] = useWatch({
    control,
    name: ["source", "target", "type", "customType", "directionality", "bookId"],
  });
  const effectiveDirectionality = resolveRelationshipDirectionality({ directionality, type });
  const draft = { bookId, customType, directionality, source, target, type };
  const rolePair = toRelationshipRolePair(draft);
  const edge = toRelationshipCreateEdge({ draft, orientation: role });
  const semantics = toRelationshipCreateSemantics({ draft, orientation: role });
  const ruleFindings = useRelationshipRuleFindings(
    JSON.stringify([toEffectiveCreateEdgeSignature(semantics), bookId]),
  );
  const existing = useRelationshipCreateExisting({
    bookId,
    edge,
    participantA: source,
    participantB: target,
    subject,
  });
  const ruleVerdict = toRelationshipRuleVerdict({
    check: existing.ruleFindings,
    server: ruleFindings.server,
  });
  const {
    duplicateNotice: { noticeRef: duplicateNoticeRef, ...duplicateNotice },
    ...submitGate
  } = useRelationshipCreateSubmitGate({
    duplicate: existing.duplicate,
    form,
    isIncomplete: semantics === null,
    isRoleMissing: rolePair !== null && effectiveDirectionality === "directed" && role === null,
    rules: {
      confirmation: ruleFindings.toConfirmation(ruleVerdict),
      focus: ruleFindings.focus,
      focusConfirmation: ruleFindings.focusConfirmation,
      verdict: ruleVerdict,
    },
  });
  const { pairErrorRef, rootErrorRef, statusRef, ...flow } = useRelationshipCreateFlow({
    bookContextKind: bookContext.kind,
    directionality: effectiveDirectionality,
    form,
    onRuleFindings: ruleFindings.report,
    orientation: role ?? "forward",
  });
  const bookChange = useRelationshipCreateBookChange({
    focusCharacterId: subject.focusCharacter?.id ?? null,
    form,
    onBookChanged: () => {
      resetRole();
      ruleFindings.clear();
      flow.resetSections();
    },
  });
  const typeActions = createRelationshipTypeActions({
    committedCustomName,
    form,
    onCustomTypeCommit: setCommittedCustomName,
    onOrientationReset: resetRole,
  });
  const isBookBlocked = bookContext.kind === "blocked";
  const isDraftDirty = isDirty || role !== null;
  const hasUnsavedDetails = Object.values(dirtyFields.bookState ?? {}).some(Boolean);
  const openExisting: RelationshipExistingActionHandler | undefined =
    onOpenExisting === undefined
      ? undefined
      : (action) => onOpenExisting({ action, hasUnsavedDetails });
  const duplicate = isBookBlocked ? null : duplicateNotice.duplicate;
  const ruleNotice =
    isBookBlocked || submitGate.ruleNotice === null || source === null || edge === null
      ? null
      : { ...submitGate.ruleNotice, candidate: toTypeLabel(edge), firstId: source.id };
  const rootErrorMessage = errors.root?.server?.message;
  const hasMessages =
    duplicate !== null ||
    ruleNotice !== null ||
    (rootErrorMessage !== undefined && rootErrorMessage !== "");

  useEffect(() => {
    onDraftChange({ isDirty: isDraftDirty, isPending: isSubmitting });
  }, [isDraftDirty, isSubmitting, onDraftChange]);

  function swapParticipants() {
    const [currentSource, currentTarget] = getValues(["source", "target"]);
    setValue("source", currentTarget, { shouldDirty: true });
    setValue("target", currentSource, { shouldDirty: true });
    clearErrors(["source", "target"]);
    flow.clearPairError();
    setRole((current) => (current === null ? null : invertCreateOrientation(current)));
  }

  function resetRole() {
    setRole(null);
    submitGate.clearRoleError();
  }

  function changeParticipant() {
    flow.clearPairError();
    resetRole();
    clearStaleDuplicateError();
  }

  function changeRole(next: CreateOrientation) {
    setRole(next);
    submitGate.clearRoleError();
    clearStaleDuplicateError();
  }

  function clearStaleDuplicateError() {
    if (!flow.hasDuplicateError()) return;
    clearErrors("type");
    existing.clearConflict();
  }

  async function save(values: RelationshipFormValues) {
    if (submitGate.isRoleMissing) {
      submitGate.revealRoleError();
      return;
    }
    const savedSemantics = toRelationshipCreateSemantics({ draft: values, orientation: role });
    if (savedSemantics === null) return;
    existing.clearConflict();
    try {
      const created = await createRelationship.mutateAsync(
        toCreateRelationshipRequest({
          bookState: values.bookState,
          confirmWarnings: submitGate.confirmWarnings,
          semantics: savedSemantics,
        }),
      );
      toast.success(
        tToast("created"),
        onOpenDetails === undefined
          ? undefined
          : {
              action: {
                label: tToast("open"),
                onClick: (event) =>
                  onOpenDetails({
                    bookId: savedSemantics.bookId,
                    relationshipId: created.id,
                    returnFocusTo: focusedElementOutside(event.currentTarget),
                  }),
              },
            },
      );
      onSaved();
    } catch (error) {
      flow.reportSaveError(error);
      if (isRelationshipDuplicateError(error)) await existing.resolveDuplicate(savedSemantics);
    }
  }

  function rejectSubmit() {
    if (submitGate.isRoleMissing) {
      flow.openErrorSections();
      submitGate.revealRoleError();
      return;
    }
    flow.rejectSubmit();
  }

  const submit = handleSubmit(save, rejectSubmit);

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      noValidate
      onSubmit={(event) => {
        if (isSubmitting || isBookBlocked) {
          event.preventDefault();
          return;
        }
        if (submitGate.holdsSubmit) {
          event.preventDefault();
          submitGate.focusBlocker();
          return;
        }
        void submit(event);
      }}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3 sm:px-6">
        <RelationshipCreateMainFields
          book={{ context: bookContext, onChange: bookChange.requestBookChange }}
          control={control}
          draft={draft}
          errors={errors}
          existing={{
            block: existing.block,
            conflictActions: existing.conflictActions,
            duplicate: duplicateNotice.duplicate,
            onOpen: openExisting,
            onRetryFocusLost: () => form.setFocus("type"),
          }}
          participants={{
            errorRef: pairErrorRef,
            focusCharacter: subject.focusCharacter,
            onChange: changeParticipant,
            onSwap: swapParticipants,
          }}
          role={{
            ...submitGate.role,
            committedCustomName,
            onChange: changeRole,
            pair: rolePair,
            value: role,
          }}
          type={{ actions: typeActions }}
        />
        {hasMessages ? (
          <div className="flex min-w-0 flex-col gap-2">
            {duplicate === null ? null : (
              <RelationshipCreateDuplicateNotice
                {...duplicate}
                messageId={duplicateNotice.messageId}
                onOpenExisting={openExisting}
                ref={duplicateNoticeRef}
              />
            )}
            {ruleNotice === null ? null : (
              <RelationshipRuleNotice
                blockTitle={tRules("block.title")}
                candidate={ruleNotice.candidate}
                checkboxRef={ruleFindings.checkboxRef}
                confirmation={ruleNotice.confirmation}
                headingRef={ruleFindings.headingRef}
                reasonId={ruleNotice.reasonId}
                related={{ firstId: ruleNotice.firstId, items: existing.pairItems }}
                verdict={ruleNotice.verdict}
              />
            )}
            <div className="outline-none empty:hidden" ref={rootErrorRef} tabIndex={-1}>
              <RelationshipFormRootError message={rootErrorMessage} />
            </div>
          </div>
        ) : null}
        <RelationshipRuleStatus verdict={ruleNotice?.verdict ?? null} />
        {isBookBlocked ? null : (
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h3 className="font-heading text-sm font-semibold text-foreground">
                {tDetails("section")}
              </h3>
              <span className="text-xs text-muted-foreground">{tDetails("optional")}</span>
            </div>
            <div className="flex min-w-0 flex-col divide-y divide-border rounded-xl border border-border bg-card">
              <RelationshipCreateStateSection
                control={control}
                errors={errors}
                onOpenChange={(open) => flow.setSectionOpen("state", open)}
                onStatusEnded={flow.openEndings}
                open={flow.sections.state}
                register={register}
                statusRef={statusRef}
              />
              <RelationshipCreatePositionsSection
                control={control}
                endingsRevealed={flow.sections.endings}
                errors={errors}
                onAddEndings={flow.addEndings}
                onOpenChange={(open) => flow.setSectionOpen("positions", open)}
                open={flow.sections.positions}
                register={register}
              />
              <RelationshipCreateSpoilersSection
                control={control}
                errors={errors}
                onOpenChange={(open) => flow.setSectionOpen("spoilers", open)}
                open={flow.sections.spoilers}
              />
            </div>
          </div>
        )}
      </div>
      <RelationshipCreateFooter
        inactive={submitGate.inactive}
        isBookBlocked={isBookBlocked}
        isSubmitting={isSubmitting}
        onCancel={onCancel}
      />
      <RelationshipBookChangeDialog {...bookChange.dialog} />
    </form>
  );
}
