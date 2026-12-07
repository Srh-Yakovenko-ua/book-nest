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
import type { RelationshipExistingNavigationHandler } from "../model/relationship-existing-action";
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
import { isRelationshipDuplicateError } from "../model/relationship-save-error";
import { useRelationshipCreateBookChange } from "../model/use-relationship-create-book-change";
import { useRelationshipCreateExisting } from "../model/use-relationship-create-existing";
import { useRelationshipCreateFamilyCycle } from "../model/use-relationship-create-family-cycle";
import { useRelationshipCreateFlow } from "../model/use-relationship-create-flow";
import { useRelationshipCreateSubmitGate } from "../model/use-relationship-create-submit-gate";
import { useRelationshipFormMessages } from "../model/use-relationship-form-messages";
import { RelationshipBookChangeDialog } from "./relationship-book-change-dialog";
import { RelationshipCreateDetailsFields } from "./relationship-create-details-fields";
import { RelationshipCreateDetailsSection } from "./relationship-create-details-section";
import { RelationshipCreateFooter } from "./relationship-create-footer";
import { RelationshipCreateMainFields } from "./relationship-create-main-fields";
import { RelationshipCreatePositionsSection } from "./relationship-create-positions-section";
import { RelationshipCreateSpoilersSection } from "./relationship-create-spoilers-section";
import { RelationshipFamilyCycleNotice } from "./relationship-family-cycle-notice";
import { RelationshipFormRootError } from "./relationship-form-root-error";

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
  const messages = useRelationshipFormMessages();
  const createRelationship = useCreateRelationship();
  const bookContext = resolveRelationshipCreateBookContext(subject);
  const [role, setRole] = useState<Nullable<CreateOrientation>>(null);
  const [committedCustomName, setCommittedCustomName] = useState("");

  const form = useForm<RelationshipFormInput, unknown, RelationshipFormValues>({
    defaultValues: relationshipCreateDefaults({
      bookId: toRelationshipCreateInitialBookId(bookContext),
      focusCharacter: subject.focusCharacter,
    }),
    mode: "onTouched",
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
  const semantics = toRelationshipCreateSemantics({ draft, orientation: role });
  const familyCycle = useRelationshipCreateFamilyCycle(toEffectiveCreateEdgeSignature(semantics));
  const existing = useRelationshipCreateExisting({
    bookId,
    edge: toRelationshipCreateEdge({ draft, orientation: role }),
    participantA: source,
    participantB: target,
    subject,
  });
  const submitGate = useRelationshipCreateSubmitGate({
    duplicate: existing.duplicate,
    form,
    isRoleMissing: rolePair !== null && effectiveDirectionality === "directed" && role === null,
  });
  const { intensityRef, pairErrorRef, rootErrorRef, statusRef, ...flow } =
    useRelationshipCreateFlow({
      bookContextKind: bookContext.kind,
      directionality: effectiveDirectionality,
      form,
      onFamilyCycle: familyCycle.report,
      orientation: role ?? "forward",
    });
  const bookChange = useRelationshipCreateBookChange({
    focusCharacterId: subject.focusCharacter?.id ?? null,
    form,
    onBookChanged: () => {
      resetRole();
      familyCycle.clear();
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

  async function save(
    values: RelationshipFormValues,
    { allowFamilyCycle }: { allowFamilyCycle: boolean },
  ) {
    const savedSemantics = toRelationshipCreateSemantics({ draft: values, orientation: role });
    if (savedSemantics === null) return;
    existing.clearConflict();
    try {
      const created = await createRelationship.mutateAsync(
        toCreateRelationshipRequest({
          allowFamilyCycle,
          bookState: values.bookState,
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

  const submit = handleSubmit(
    (values) => save(values, { allowFamilyCycle: false }),
    flow.rejectSubmit,
  );
  const submitAllowingFamilyCycle = handleSubmit(
    (values) => save(values, { allowFamilyCycle: true }),
    flow.rejectSubmit,
  );

  function confirmFamilyCycle() {
    if (isSubmitting || familyCycle.warning === null || !familyCycle.warning.overridable) return;
    if (submitGate.isBlocked) {
      submitGate.focusReason();
      return;
    }
    void submitAllowingFamilyCycle();
  }

  return (
    <form
      className="flex min-h-0 flex-1 flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        if (isSubmitting || isBookBlocked) {
          event.preventDefault();
          return;
        }
        if (submitGate.isBlocked) {
          event.preventDefault();
          submitGate.focusReason();
          return;
        }
        void submit(event);
      }}
    >
      <div className="-mx-3 flex min-h-0 flex-col gap-4 overflow-y-auto px-3 py-0.5">
        <RelationshipCreateMainFields
          book={{ context: bookContext, onChange: bookChange.requestBookChange }}
          control={control}
          draft={draft}
          duplicateNotice={submitGate.duplicateNotice}
          errors={errors}
          existing={{
            block: existing.block,
            conflictActions: existing.conflictActions,
            onOpen:
              onOpenExisting === undefined
                ? undefined
                : (action) => onOpenExisting({ action, hasUnsavedDetails }),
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
        {isBookBlocked ? null : (
          <>
            <RelationshipCreateDetailsSection
              onOpenChange={(open) => flow.setSectionOpen("details", open)}
              open={flow.sections.details}
            >
              <RelationshipCreateDetailsFields
                control={control}
                errors={errors}
                intensityRef={intensityRef}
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
            </RelationshipCreateDetailsSection>
            {familyCycle.warning === null ? null : (
              <RelationshipFamilyCycleNotice
                isPending={isSubmitting}
                onConfirm={confirmFamilyCycle}
                overridable={familyCycle.warning.overridable}
              />
            )}
          </>
        )}
        <div className="outline-none empty:hidden" ref={rootErrorRef} tabIndex={-1}>
          <RelationshipFormRootError message={errors.root?.server?.message} />
        </div>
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
