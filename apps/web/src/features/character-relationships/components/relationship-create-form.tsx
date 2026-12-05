"use client";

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
import { useRelationshipFormMessages } from "../model/use-relationship-form-messages";
import { RelationshipBookChangeDialog } from "./relationship-book-change-dialog";
import { RelationshipCreateDetailsFields } from "./relationship-create-details-fields";
import { RelationshipCreateDetailsSection } from "./relationship-create-details-section";
import { RelationshipCreateFooter } from "./relationship-create-footer";
import { RelationshipCreateMainFields } from "./relationship-create-main-fields";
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
  const [orientation, setOrientation] = useState<CreateOrientation>("forward");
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
  const semantics = toRelationshipCreateSemantics({ draft, orientation });
  const announcedSemantics = toRelationshipCreateSemantics({
    draft: { ...draft, customType: committedCustomName },
    orientation,
  });
  const familyCycle = useRelationshipCreateFamilyCycle(toEffectiveCreateEdgeSignature(semantics));
  const existing = useRelationshipCreateExisting({
    bookId,
    edge: toRelationshipCreateEdge({ draft, orientation }),
    participantA: source,
    participantB: target,
    subject,
  });
  const { detailsRef, pairErrorRef, rootErrorRef, ...flow } = useRelationshipCreateFlow({
    bookContextKind: bookContext.kind,
    directionality: effectiveDirectionality,
    form,
    onFamilyCycle: familyCycle.report,
    orientation,
  });
  const bookChange = useRelationshipCreateBookChange({
    focusCharacterId: subject.focusCharacter?.id ?? null,
    form,
    onBookChanged: () => {
      setOrientation("forward");
      familyCycle.clear();
      flow.resetSections();
    },
  });
  const typeActions = createRelationshipTypeActions({
    form,
    onOrientationReset: () => setOrientation("forward"),
  });
  const isBookBlocked = bookContext.kind === "blocked";
  const isDraftDirty = isDirty || orientation !== "forward";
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
    if (effectiveDirectionality === "directed") setOrientation(invertCreateOrientation);
  }

  async function save(
    values: RelationshipFormValues,
    { allowFamilyCycle }: { allowFamilyCycle: boolean },
  ) {
    const savedSemantics = toRelationshipCreateSemantics({ draft: values, orientation });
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
        void submit(event);
      }}
    >
      <div className="-mx-1 flex min-h-0 flex-col gap-5 overflow-y-auto px-1 py-0.5">
        <RelationshipCreateMainFields
          book={{ context: bookContext, onChange: bookChange.requestBookChange }}
          control={control}
          draft={draft}
          errors={errors}
          existing={{
            block: existing.block,
            conflictActions: existing.conflictActions,
            onOpen:
              onOpenExisting === undefined
                ? undefined
                : (action) => onOpenExisting({ action, hasUnsavedDetails }),
          }}
          orientation={{ onChange: setOrientation, value: orientation }}
          participants={{
            errorRef: pairErrorRef,
            focusCharacter: subject.focusCharacter,
            onChange: flow.clearPairError,
            onSwap: swapParticipants,
          }}
          preview={{ announced: announcedSemantics, current: semantics }}
          type={{ actions: typeActions, onCustomTypeCommit: setCommittedCustomName }}
        />
        {isBookBlocked ? null : (
          <>
            <RelationshipCreateDetailsSection
              contentRef={detailsRef}
              onOpenChange={(open) => flow.setSectionOpen("details", open)}
              open={flow.sections.details}
            >
              <RelationshipCreateDetailsFields
                control={control}
                errors={errors}
                onSectionOpenChange={flow.setSectionOpen}
                onStatusEnded={flow.openPositions}
                register={register}
                sections={flow.sections}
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
        <div className="outline-none" ref={rootErrorRef} tabIndex={-1}>
          <RelationshipFormRootError message={errors.root?.server?.message} />
        </div>
      </div>
      <RelationshipCreateFooter
        isBookBlocked={isBookBlocked}
        isSubmitting={isSubmitting}
        onCancel={onCancel}
      />
      <RelationshipBookChangeDialog {...bookChange.dialog} />
    </form>
  );
}
