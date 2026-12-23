"use client";

import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { CHARACTER_TEXT_MAX } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { initials } from "@/lib/initials";
import { isPatchSaved } from "@/lib/is-patch-saved";

import type {
  CharacterImpressionFormInput,
  CharacterImpressionFormTarget,
  CharacterImpressionFormValues,
} from "../model/character-impression-form";

import { characterChangeEffects } from "../api/character-change-effects";
import { readSavedImpression } from "../api/read-saved-impression";
import { bookCharacterChangeOf, useUpdateBookCharacter } from "../api/use-update-book-character";
import { firstFocusable } from "../model/character-impression-focus";
import {
  buildCharacterImpressionFormSchema,
  characterImpressionFormDefaults,
  characterImpressionPatch,
  toCharacterImpressionInput,
} from "../model/character-impression-form";
import { CharacterImpressionFormFields } from "./character-impression-form-fields";

type CharacterImpressionFormDialogProps = CharacterImpressionSubject & {
  focusFallback: () => void;
  onClose: () => void;
  onSpoilerSaved: () => void;
  open: boolean;
  returnFocusRef: RefObject<Nullable<HTMLElement>>;
  target: CharacterImpressionFormTarget;
};

type CharacterImpressionSubject = {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
};

export function CharacterImpressionFormDialog({
  appearance,
  character,
  focusFallback,
  onClose,
  onSpoilerSaved,
  open,
  returnFocusRef,
  target,
}: CharacterImpressionFormDialogProps) {
  const t = useTranslations("characters.page.hub.impressions.form");
  const dialog = useFormDialog({ onClose, open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        const trigger = firstFocusable([returnFocusRef.current]);
        if (trigger === null) {
          focusFallback();
          return;
        }
        trigger.focus();
      }}
      size="extended"
      title={target.mode === "edit" ? t("editTitle") : t("createTitle")}
    >
      <CharacterImpressionForm
        {...dialog.form}
        appearance={appearance}
        character={character}
        onSpoilerSaved={onSpoilerSaved}
        target={target}
      />
    </FormDialogFrame>
  );
}

function CharacterImpressionForm({
  appearance,
  character,
  onCancel,
  onDone,
  onDraftChange,
  onSpoilerSaved,
  target,
}: CharacterImpressionSubject &
  FormDialogControls & { onSpoilerSaved: () => void; target: CharacterImpressionFormTarget }) {
  const t = useTranslations("characters.page.hub.impressions");
  const tForm = useTranslations("common.form");
  const queryClient = useQueryClient();
  const updateBookCharacter = useUpdateBookCharacter();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [baseline, setBaseline] = useState(() => characterImpressionFormDefaults(target));
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [isLaterInputLeft, setLaterInputLeft] = useState(false);
  const [isEdit, setEdit] = useState(target.mode === "edit");

  const form = useForm<CharacterImpressionFormInput, unknown, CharacterImpressionFormValues>({
    defaultValues: baseline,
    mode: "onChange",
    resolver: zodResolver(
      buildCharacterImpressionFormSchema({
        textRequired: t("form.errors.textRequired"),
        textTooLong: t("form.errors.textTooLong", { max: CHARACTER_TEXT_MAX.longText }),
      }),
    ),
    shouldFocusError: false,
  });
  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
  } = form;
  const isChanged = useWatch({
    compute: (current: CharacterImpressionFormInput) =>
      characterImpressionPatch({ baseline, current }) !== null,
    control,
  });
  const isUnchangedEdit = isEdit && !isChanged;
  const failureMessage = t(isEdit ? "toast.updateError" : "toast.createError");

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: isChanged,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tForm("errors.gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) =>
        field === "personalImpression"
          ? { message: tForm("errors.invalidValue"), path: "personalImpression" }
          : null,
    });
    return isFullyHandled ? null : failureMessage;
  }

  function save(values: CharacterImpressionFormValues) {
    if (outcome.isUnresolved) return;
    const patch = isEdit
      ? characterImpressionPatch({ baseline, current: values })
      : toCharacterImpressionInput(values);
    if (patch === null) return;
    const scope = { bookId: appearance.bookId, characterId: character.id };
    setFormError(null);
    setLaterInputLeft(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error));
        else toast.error(failureMessage);
      },
      onSaved: ({ hasLaterInput, isMounted }) => {
        if (values.personalImpressionIsSpoiler) onSpoilerSaved();
        toast.success(t(isEdit ? "toast.updated" : "toast.created"));
        if (!isMounted) return;
        if (hasLaterInput) {
          setBaseline(values);
          setEdit(true);
          setLaterInputLeft(true);
          return;
        }
        onDone();
      },
      readInput: () => getValues(),
      refreshVerified: () =>
        characterChangeEffects.charactersChanged(queryClient, {
          bookId: scope.bookId,
          change: bookCharacterChangeOf(patch),
        }),
      verify: async () => {
        const saved = await readSavedImpression(scope);
        return saved !== null && isPatchSaved({ patch, record: saved });
      },
      write: () => updateBookCharacter.mutateAsync({ ...scope, input: patch }),
    });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => void handleSubmit(save)(event)}
      ref={formRef}
    >
      <FormDialogBody>
        <ImpressionContext bookTitle={appearance.book.title} character={character} />
        <CharacterImpressionFormFields control={control} errors={errors} register={register} />
        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {isLaterInputLeft ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isUnchangedEdit ? tForm("noChanges") : undefined}
        isBusy={outcome.isBusy}
        isSubmitDisabled={isUnchangedEdit || outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={isEdit ? tForm("save") : t("form.submitCreate")}
      />
    </FormDialogForm>
  );
}

function ImpressionContext({
  bookTitle,
  character,
}: {
  bookTitle: string;
  character: CharacterDetailsView;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar size="lg">
        {character.avatar === null ? null : (
          <AvatarImage alt="" src={character.avatar.urls.thumb} />
        )}
        <AvatarFallback>{initials(character.name)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="line-clamp-2 text-sm font-medium wrap-anywhere text-foreground">
          {character.name}
        </p>
        <p className="line-clamp-2 text-xs wrap-anywhere text-muted-foreground">{bookTitle}</p>
      </div>
    </div>
  );
}
