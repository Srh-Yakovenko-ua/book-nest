"use client";

import type { Nullable, ProfileView } from "@app/shared";

import { PROFILE_INPUT_LIMITS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { RefetchErrorBanner, type RefetchErrorState } from "@/components/refetch-error-banner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

import type { ProfileFormInput, ProfileFormValues } from "../model/profile-form";

import { useConfirmProfileUpdate } from "../api/use-confirm-profile-update";
import { useUpdateProfile } from "../api/use-update-profile";
import {
  changedProfileFields,
  hasProfileChanges,
  PROFILE_NICKNAME_TAKEN,
  profileFormSchemaFor,
  toProfileFormInput,
} from "../model/profile-form";
import { ProfileFieldError } from "./profile-field-error";

type ProfileEditFormProps = FormDialogControls & {
  profile: ProfileView;
  refetchError: Nullable<RefetchErrorState>;
};

export function ProfileEditForm({
  onCancel,
  onDone,
  onDraftChange,
  profile,
  refetchError,
}: ProfileEditFormProps) {
  const t = useTranslations("profile");
  const tForm = useTranslations("common.form");
  const updateProfile = useUpdateProfile();
  const confirmProfileUpdate = useConfirmProfileUpdate();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const fieldId = useId();
  const ids = {
    bio: `${fieldId}-bio`,
    bioError: `${fieldId}-bio-error`,
    bioHint: `${fieldId}-bio-hint`,
    name: `${fieldId}-name`,
    nameError: `${fieldId}-name-error`,
    nickname: `${fieldId}-nickname`,
    nicknameError: `${fieldId}-nickname-error`,
    nicknameHint: `${fieldId}-nickname-hint`,
  };
  const [savedProfile, setSavedProfile] = useState(profile);
  const [baseline] = useState(() => toProfileFormInput(profile));
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);

  const form = useForm<ProfileFormInput, unknown, ProfileFormValues>({
    defaultValues: baseline,
    mode: "onTouched",
    resolver: zodResolver(profileFormSchemaFor(savedProfile)),
    shouldFocusError: false,
  });
  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
    setError,
  } = form;
  const current = { ...baseline, ...useWatch({ control }) };
  const isDirty = hasProfileChanges({ initial: savedProfile, values: current });

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorStatus(error, HTTP_STATUS.conflict)) {
      setError("nickname", { type: PROFILE_NICKNAME_TAKEN });
      return null;
    }
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        switch (field) {
          case "bio":
          case "name":
          case "nickname":
            return { message: t("errors.invalid"), path: field };
          default:
            return null;
        }
      },
    });
    return isFullyHandled ? null : t("dialog.saveError");
  }

  function save(values: ProfileFormValues) {
    if (outcome.isUnresolved) return;
    const patch = changedProfileFields({ initial: savedProfile, values });
    if (Object.keys(patch).length === 0) return;
    setFormError(null);
    setHasLaterInput(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error));
        else toast.error(t("dialog.saveError"));
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted }) => {
        toast.success(t("dialog.saved"));
        if (!isMounted) return;
        if (!isEditedSince) {
          onDone();
          return;
        }
        setSavedProfile((previous) => ({ ...previous, ...patch }));
        setHasLaterInput(true);
      },
      readInput: () => getValues(),
      refreshVerified: null,
      verify: () => confirmProfileUpdate(patch),
      write: () => updateProfile.mutateAsync(patch),
    });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => void handleSubmit(save)(event)}
      ref={formRef}
    >
      <FormDialogBody>
        <RefetchErrorBanner message={tForm("errors.refetch")} state={refetchError} />

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor={ids.name} requirement="required">
            {t("fields.name")}
          </FormFieldLabel>
          <Input
            aria-describedby={errors.name ? ids.nameError : undefined}
            aria-invalid={errors.name !== undefined}
            aria-required
            autoComplete="name"
            className="h-10"
            id={ids.name}
            {...register("name")}
          />
          <ProfileFieldError error={errors.name} field="name" id={ids.nameError} />
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor={ids.nickname} requirement="optional">
            {t("fields.nickname")}
          </FormFieldLabel>
          <Input
            aria-describedby={
              errors.nickname ? `${ids.nicknameHint} ${ids.nicknameError}` : ids.nicknameHint
            }
            aria-invalid={errors.nickname !== undefined}
            autoCapitalize="none"
            autoComplete="nickname"
            className="h-10"
            id={ids.nickname}
            spellCheck={false}
            {...register("nickname")}
          />
          <ProfileFieldError error={errors.nickname} field="nickname" id={ids.nicknameError} />
          <p className="text-xs leading-relaxed text-muted-foreground" id={ids.nicknameHint}>
            {t("fields.nicknameHint", {
              max: PROFILE_INPUT_LIMITS.nicknameMax,
              min: PROFILE_INPUT_LIMITS.nicknameMin,
            })}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor={ids.bio} requirement="optional">
            {t("fields.bio")}
          </FormFieldLabel>
          <Textarea
            aria-describedby={errors.bio ? `${ids.bioHint} ${ids.bioError}` : ids.bioHint}
            aria-invalid={errors.bio !== undefined}
            className="min-h-20"
            id={ids.bio}
            {...register("bio")}
          />
          <ProfileFieldError error={errors.bio} field="bio" id={ids.bioError} />
          <p className="text-xs leading-relaxed text-muted-foreground" id={ids.bioHint}>
            {t("fields.bioHint", { max: PROFILE_INPUT_LIMITS.bioMax })}
          </p>
        </div>

        <dl className="flex flex-col gap-1">
          <dt className="text-sm font-medium text-foreground">{t("fields.email")}</dt>
          <dd className="text-sm break-all text-muted-foreground">
            {savedProfile.email === "" ? t("fields.emailMissing") : savedProfile.email}
          </dd>
        </dl>

        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isDirty ? undefined : tForm("noChanges")}
        isBusy={outcome.isBusy}
        isSubmitDisabled={!isDirty || outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={tForm("save")}
      />
    </FormDialogForm>
  );
}
