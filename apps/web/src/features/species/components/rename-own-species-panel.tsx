"use client";

import type { Nullable, OwnSpeciesView, SpeciesNameInput, SpeciesOptionView } from "@app/shared";

import { collapseSpaces, SPECIES_SEARCH, SpeciesNameInputSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useLocalizedResolver } from "@/hooks/use-localized-resolver";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import type { SpeciesFailure } from "../model/species-failure";
import type { SpeciesSelection } from "../model/species-selection";

import { useConfirmSpeciesRename } from "../api/use-confirm-species-rename";
import { useRenameSpecies } from "../api/use-rename-species";
import { useSpeciesCandidates } from "../api/use-species-candidates";
import { toSpeciesFailure } from "../model/species-failure";
import { speciesSearchTerm } from "../model/species-search-term";
import { selectionFromOption } from "../model/species-selection";
import { ClampedSpeciesName } from "./clamped-species-name";
import { SpeciesFailureMessage } from "./species-failure-message";

type RenameOwnSpeciesPanelProps = Pick<FormDialogControls, "onDraftChange"> & {
  onBack: () => void;
  onMergeInto: (target: Nullable<SpeciesSelection>) => void;
  onRenamed: (species: SpeciesOptionView) => void;
  species: OwnSpeciesView;
};

type RenameRejection = { failure: SpeciesFailure; name: string };

const RENAME_FIELD_IDS = {
  error: "rename-own-species-error",
  input: "rename-own-species",
} as const;

const SIMILAR_SPECIES_SHOWN = 3;

export function RenameOwnSpeciesPanel({
  onBack,
  onDraftChange,
  onMergeInto,
  onRenamed,
  species,
}: RenameOwnSpeciesPanelProps) {
  const t = useTranslations("species.manage.renamePanel");
  const tErrors = useTranslations("species.errors");
  const tForm = useTranslations("common.form");
  const tToast = useTranslations("species.manage.toast");
  const renameSpecies = useRenameSpecies();
  const confirmRename = useConfirmSpeciesRename();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [baseline, setBaseline] = useState(species.name);
  const [rejection, setRejection] = useState<Nullable<RenameRejection>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);
  const [isBackPromptOpen, setBackPromptOpen] = useState(false);
  const invalidMessage = t("invalid", { max: SPECIES_SEARCH.nameMax });
  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
    setFocus,
  } = useForm<SpeciesNameInput>({
    defaultValues: { name: baseline },
    resolver: useLocalizedResolver(SpeciesNameInputSchema, {
      name: { invalid: invalidMessage, required: invalidMessage },
    }),
    shouldFocusError: false,
  });

  useEffect(() => {
    setFocus("name", { shouldSelect: true });
  }, [setFocus]);

  const name = useWatch({ control, name: "name" });
  const collapsedName = collapseSpaces(name);
  const isUnchanged = collapsedName === baseline;
  const term = speciesSearchTerm(useDebouncedValue(name, SPECIES_SEARCH.debounceMs));
  const isLookupCurrent = !isUnchanged && term === name.trim();
  const candidates = useSpeciesCandidates({ enabled: isLookupCurrent, name: term });
  const isOther = (option: SpeciesOptionView) => option.id !== species.id;
  const lookup = isLookupCurrent ? candidates.data : undefined;
  const exact =
    lookup?.exact !== undefined && lookup.exact !== null && isOther(lookup.exact)
      ? lookup.exact
      : null;
  const similar = exact === null ? (lookup?.similar ?? []).filter(isOther) : [];
  const failure = rejection?.name === collapsedName ? rejection.failure : null;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: !isUnchanged,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  function goBack() {
    if (isUnchanged && !outcome.isUnresolved) {
      onBack();
      return;
    }
    setBackPromptOpen(true);
  }

  function rename(input: SpeciesNameInput) {
    if (isUnchanged || exact !== null || outcome.isUnresolved) return;
    setRejection(null);
    setHasLaterInput(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        const rejected = toSpeciesFailure(error);
        if (isMounted) setRejection({ failure: rejected, name: input.name });
        else toast.error(tErrors("generic"));
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted, result }) => {
        const renamed = result ?? { ...species, name: input.name };
        toast.success(tToast("renamed", { name: renamed.name }));
        if (!isMounted) return;
        if (!isEditedSince) {
          onRenamed(renamed);
          return;
        }
        setBaseline(renamed.name);
        setHasLaterInput(true);
      },
      readInput: () => getValues(),
      refreshVerified: null,
      verify: () => confirmRename({ name: input.name, speciesId: species.id }),
      write: () => renameSpecies.mutateAsync({ input, speciesId: species.id }),
    });
  }

  return (
    <>
      <FormDialogForm
        isBusy={outcome.isBusy}
        onSubmit={(event) => void handleSubmit(rename)(event)}
        ref={formRef}
      >
        <FormDialogBody>
          <h3 className="font-heading text-base font-semibold text-foreground">{t("title")}</h3>

          <dl className="flex flex-col gap-1">
            <dt className="text-xs font-medium text-muted-foreground">{t("currentName")}</dt>
            <dd className="text-sm font-medium text-foreground">
              <ClampedSpeciesName name={baseline} />
            </dd>
          </dl>

          <div className="flex flex-col gap-2">
            <FormFieldLabel htmlFor={RENAME_FIELD_IDS.input} requirement="required">
              {t("label")}
            </FormFieldLabel>
            <Input
              aria-describedby={errors.name === undefined ? undefined : RENAME_FIELD_IDS.error}
              aria-invalid={errors.name !== undefined}
              aria-required
              autoComplete="off"
              className="h-10"
              id={RENAME_FIELD_IDS.input}
              maxLength={SPECIES_SEARCH.nameMax}
              {...register("name")}
            />
            <FieldError error={errors.name} id={RENAME_FIELD_IDS.error} />
          </div>

          <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
            {exact === null ? null : <DuplicateHint holder={exact} onMergeInto={onMergeInto} />}
            {similar.length === 0 ? null : (
              <div className="flex flex-col gap-1.5 rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                <p>{t("similar")}</p>
                <ul className="flex flex-col gap-1">
                  {similar.slice(0, SIMILAR_SPECIES_SHOWN).map((option) => (
                    <li className="font-medium text-foreground" key={option.id}>
                      <ClampedSpeciesName name={option.name} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {failure === null ? null : failure.kind === "duplicate" ? (
              exact === null ? (
                <DuplicateHint holder={failure.holder} onMergeInto={onMergeInto} />
              ) : null
            ) : (
              <SpeciesFailureMessage failure={failure} />
            )}
          </div>
          {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
          <UnknownOutcomeNotice state={outcome.notice} />
        </FormDialogBody>
        <FormDialogFooter
          cancelLabel={t("back")}
          hint={isUnchanged ? tForm("noChanges") : undefined}
          isBusy={outcome.isBusy}
          isSubmitDisabled={isUnchanged || exact !== null || outcome.isUnresolved}
          onCancel={goBack}
          submitLabel={tForm("save")}
        />
      </FormDialogForm>
      <DiscardChangesDialog
        isUnresolved={outcome.isUnresolved}
        onConfirm={onBack}
        onOpenChange={setBackPromptOpen}
        open={isBackPromptOpen}
      />
    </>
  );
}

function DuplicateHint({
  holder,
  onMergeInto,
}: {
  holder: Nullable<SpeciesOptionView>;
  onMergeInto: (target: Nullable<SpeciesSelection>) => void;
}) {
  const t = useTranslations("species.manage.renamePanel");

  return (
    <div className="flex flex-col items-start gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-foreground sm:flex-row sm:items-center">
      <span className="flex min-w-0 flex-1 items-start gap-2 wrap-anywhere">
        <UiIcon className="mt-0.5 shrink-0 text-warning" name="alert-triangle" size={16} />
        {holder === null ? t("duplicateUnknown") : t("duplicate", { name: holder.name })}
      </span>
      {holder === null ? null : (
        <Button
          onClick={() => onMergeInto(selectionFromOption(holder))}
          size="xs"
          type="button"
          variant="outline"
        >
          {t("mergeIntoExisting")}
        </Button>
      )}
    </div>
  );
}
