"use client";

import type { Nullable, RelationshipIdentity } from "@app/shared";

import { collapseSpaces } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormDialogBody, FormDialogForm } from "@/components/form-dialog-frame";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import type { RelationshipDetailsOpener } from "../model/relationship-adapter";
import type { RelationshipAuthoringSubject } from "../model/relationship-authoring";
import type {
  CreateOrientation,
  RelationshipCreateSemantics,
} from "../model/relationship-create-semantics";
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
import { toRelationshipCreateIdentity } from "../model/relationship-pair-match";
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
import { RelationshipBookDetails } from "./relationship-book-details";
import { RelationshipBookDetailsPositionsSection } from "./relationship-book-details-positions-section";
import { RelationshipBookDetailsSpoilersSection } from "./relationship-book-details-spoilers-section";
import { RelationshipBookDetailsStateSection } from "./relationship-book-details-state-section";
import { RelationshipCreateDuplicateNotice } from "./relationship-create-duplicate-notice";
import { RelationshipCreateFooter } from "./relationship-create-footer";
import { RelationshipCreateMainFields } from "./relationship-create-main-fields";
import { RelationshipFormRootError } from "./relationship-form-root-error";
import { RelationshipOwnedDuplicateNotice } from "./relationship-owned-duplicate-notice";
import { RelationshipRuleNotice } from "./relationship-rule-notice";
import { RelationshipRuleStatus } from "./relationship-rule-status";

type RelationshipCreateFormProps = Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  onManageCreated?: (relationshipId: string) => void;
  onOpenDetails?: RelationshipDetailsOpener;
  onOpenExisting?: RelationshipExistingNavigationHandler;
  onSaved: () => void;
  subject: RelationshipAuthoringSubject;
};

export function RelationshipCreateForm({
  onCancel,
  onDraftChange,
  onManageCreated,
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
  const outcome = useSubmissionOutcome();
  const toTypeLabel = useRelationshipCreateTypeLabel();
  const bookContext = resolveRelationshipCreateBookContext(subject);
  const [role, setRole] = useState<Nullable<CreateOrientation>>(null);
  const [committedCustomName, setCommittedCustomName] = useState("");
  const [ownedDuplicate, setOwnedDuplicate] = useState<Nullable<RelationshipIdentity>>(null);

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
    isBusy: outcome.isBusy,
    onRuleFindings: ruleFindings.report,
    orientation: role ?? "forward",
  });
  const bookChange = useRelationshipCreateBookChange({
    focusCharacterId: subject.focusCharacter?.id ?? null,
    form,
    onBookChanged: () => {
      ruleFindings.clear();
      flow.resetSections();
      submitGate.clearRoleError();
      clearStaleDuplicateError();
    },
    onPairBroken: resetRole,
  });
  const typeActions = createRelationshipTypeActions({
    committedCustomName,
    form,
    onCustomTypeCommit: setCommittedCustomName,
    onOrientationReset: resetRole,
  });
  const isBookBlocked = bookContext.kind === "blocked";
  const isSubmitBlocked = isBookBlocked || outcome.isUnresolved;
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
    ownedDuplicate !== null ||
    ruleNotice !== null ||
    (rootErrorMessage !== undefined && rootErrorMessage !== "");

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: isDraftDirty,
    isPending: isSubmitting,
    isUnresolved: outcome.isUnresolved,
  });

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
    bookChange.forgetReplacedCounterparts();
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
    setOwnedDuplicate(null);
    if (!flow.hasDuplicateError()) return;
    clearErrors("type");
    existing.clearConflict();
  }

  function announceCreated({
    bookId,
    isWholeHidden,
    relationshipId,
  }: {
    bookId: Nullable<string>;
    isWholeHidden: boolean;
    relationshipId: string;
  }) {
    if (isWholeHidden) {
      toast.success(
        tToast("saved"),
        onManageCreated === undefined
          ? undefined
          : {
              action: {
                label: tToast("manageRecord"),
                onClick: () => onManageCreated(relationshipId),
              },
            },
      );
      return;
    }
    toast.success(
      tToast("created"),
      onOpenDetails === undefined
        ? undefined
        : {
            action: {
              label: tToast("open"),
              onClick: (event) =>
                onOpenDetails({
                  bookId,
                  relationshipId,
                  returnFocusTo: focusedElementOutside(event.currentTarget),
                }),
            },
          },
    );
  }

  async function save(values: RelationshipFormValues) {
    if (submitGate.isRoleMissing) {
      submitGate.revealRoleError();
      return;
    }
    const savedSemantics = toRelationshipCreateSemantics({ draft: values, orientation: role });
    if (savedSemantics === null) return;
    existing.clearConflict();
    setOwnedDuplicate(null);
    let duplicateLookup = Promise.resolve();
    await outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (!isMounted) {
          toast.error(tToast("createError"));
          return;
        }
        flow.reportSaveError(error);
        if (isRelationshipDuplicateError(error)) duplicateLookup = explainDuplicate(savedSemantics);
      },
      onSaved: ({ isMounted, result }) => {
        if (result === undefined) return;
        announceCreated({
          bookId: savedSemantics.bookId,
          isWholeHidden: values.bookState.hideRelationshipAsSpoiler,
          relationshipId: result.id,
        });
        if (isMounted) onSaved();
      },
      refreshVerified: null,
      verify: null,
      write: () =>
        createRelationship.mutateAsync(
          toCreateRelationshipRequest({
            bookState: values.bookState,
            confirmWarnings: submitGate.confirmWarnings,
            semantics: savedSemantics,
          }),
        ),
    });
    await duplicateLookup;
  }

  async function explainDuplicate(savedSemantics: RelationshipCreateSemantics) {
    const isReaderMatch = await existing.resolveDuplicate(savedSemantics);
    if (!isReaderMatch) setOwnedDuplicate(toRelationshipCreateIdentity(savedSemantics));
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
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => {
        if (isSubmitting || isSubmitBlocked) return;
        if (bookChange.counterpartCheck.kind === "checking") return;
        if (submitGate.holdsSubmit) {
          submitGate.focusBlocker();
          return;
        }
        void submit(event);
      }}
    >
      <FormDialogBody>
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
            check: bookChange.counterpartCheck,
            errorRef: pairErrorRef,
            focusCharacter: subject.focusCharacter,
            onChange: changeParticipant,
            onRetryCheck: bookChange.retryCounterpartCheck,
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
            {ownedDuplicate === null ? null : (
              <RelationshipOwnedDuplicateNotice
                identity={ownedDuplicate}
                onOpenExisting={openExisting}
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
          <RelationshipBookDetails note={tDetails("optional")} title={tDetails("section")}>
            <RelationshipBookDetailsStateSection
              control={control}
              errors={errors}
              onOpenChange={(open) => flow.setSectionOpen("state", open)}
              onStatusEnded={flow.openEndings}
              open={flow.sections.state}
              register={register}
              statusRef={statusRef}
            />
            <RelationshipBookDetailsPositionsSection
              control={control}
              endingsRevealed={flow.sections.endings}
              errors={errors}
              onAddEndings={flow.addEndings}
              onOpenChange={(open) => flow.setSectionOpen("positions", open)}
              open={flow.sections.positions}
              register={register}
            />
            <RelationshipBookDetailsSpoilersSection
              control={control}
              errors={errors}
              onOpenChange={(open) => flow.setSectionOpen("spoilers", open)}
              open={flow.sections.spoilers}
            />
          </RelationshipBookDetails>
        )}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <RelationshipCreateFooter
        inactive={submitGate.inactive}
        isSubmitBlocked={isSubmitBlocked}
        isSubmitting={isSubmitting}
        onCancel={onCancel}
      />
      <RelationshipBookChangeDialog {...bookChange.dialog} />
    </FormDialogForm>
  );
}
