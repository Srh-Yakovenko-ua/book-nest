"use client";

import type {
  LibraryPublisherDetail,
  Nullable,
  PublisherDuplicateCandidate,
  UpdatePublisherInput,
} from "@app/shared";

import {
  collapseSpaces,
  normalizeName,
  PUBLISHER_LIMITS,
  PUBLISHER_NAME_ERROR_CODES,
  PublisherFoundedYearSchema,
  PublisherWebsiteUrlSchema,
  TaxonomyNameSchema,
  UpdatePublisherInputSchema,
} from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { CountrySelect } from "@/components/country-select";
import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { YearPicker } from "@/components/ui/year-picker";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import {
  distinctMatchedName,
  isReliableMatch,
  PUBLISHER_LOOKUP,
  usePublisherDuplicateCandidates,
} from "@/features/books/api/use-publisher-duplicate-candidates";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import {
  applyMappedFieldErrors,
  HTTP_STATUS,
  isApiErrorCode,
  isApiErrorStatus,
} from "@/lib/api-errors";
import { emptyToNull } from "@/lib/empty-to-null";

import { readFreshPublisher } from "../api/read-fresh-publisher";
import { applyUpdatedPublisher, useUpdatePublisher } from "../api/use-update-publisher";

type EditPublisherDialogProps = {
  details: LibraryPublisherDetail;
  onCloseAutoFocus: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type EditPublisherFormValues = {
  countryCode: Nullable<string>;
  foundedYear: Nullable<number>;
  name: string;
  websiteUrl: string;
};

type PublisherField = keyof EditPublisherFormValues;

const PUBLISHER_FIELDS = ["countryCode", "foundedYear", "name", "websiteUrl"] as const;

type PublisherLookupState = {
  conflictingPublisher: Nullable<PublisherDuplicateCandidate>;
  lookupUnavailable: boolean;
};

export function EditPublisherDialog({
  details,
  onCloseAutoFocus,
  onOpenChange,
  open,
}: EditPublisherDialogProps) {
  const t = useTranslations("publishers.details.editDialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={t("title")}
    >
      <EditPublisherForm {...dialog.form} details={details} />
    </FormDialogFrame>
  );
}

function DuplicateNotice({
  conflictingPublisher,
  keepsOwnName,
}: {
  conflictingPublisher: Nullable<PublisherDuplicateCandidate>;
  keepsOwnName: boolean;
}) {
  const t = useTranslations("publishers.details.editDialog");
  if (conflictingPublisher === null) return null;

  const { name } = conflictingPublisher;
  const matchedName = distinctMatchedName(conflictingPublisher);

  if (keepsOwnName) {
    return (
      <p className="text-xs text-muted-foreground" role="status">
        {matchedName === null
          ? t("duplicateSelf", { name })
          : t("duplicateSelfAlias", { matchedName, name })}
      </p>
    );
  }

  return (
    <p className="text-xs text-warning" role="status">
      {matchedName === null
        ? t("duplicateTaken", { name })
        : t("duplicateTakenAlias", { matchedName, name })}
    </p>
  );
}

function EditPublisherForm({
  details,
  onCancel,
  onDone,
  onDraftChange,
}: FormDialogControls & { details: LibraryPublisherDetail }) {
  const t = useTranslations("publishers.details.editDialog");
  const tYearPicker = useTranslations("books.library.filters.yearPicker");
  const tToast = useTranslations("publishers.details.toast");
  const tForm = useTranslations("common.form");
  const queryClient = useQueryClient();
  const updatePublisher = useUpdatePublisher(details.id);
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);
  const [baseline, setBaseline] = useState(() => publisherFormValues(details));

  const formSchema = z.object({
    countryCode: z.string().nullable(),
    foundedYear: z
      .number()
      .nullable()
      .refine((year) => year === null || PublisherFoundedYearSchema.safeParse(year).success, {
        message: t("invalidYear"),
      }),
    name: z.string().refine((value) => TaxonomyNameSchema.safeParse(value).success, {
      message: t("invalidName"),
    }),
    websiteUrl: z
      .string()
      .refine(
        (value) => value.trim() === "" || PublisherWebsiteUrlSchema.safeParse(value).success,
        {
          message: t("invalidUrl"),
        },
      ),
  });

  const form = useForm<EditPublisherFormValues>({
    defaultValues: baseline,
    mode: "onTouched",
    resolver: zodResolver(formSchema),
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
  const isDirty = publisherChanges({ baseline, current }).length > 0;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  const { conflictingPublisher, lookupUnavailable } = useConflictingPublisher({
    name: current.name,
    publisherId: details.id,
  });
  const keepsOwnName = normalizeName(current.name) === normalizeName(baseline.name);
  const showLookupUnavailable = lookupUnavailable && conflictingPublisher === null && !keepsOwnName;

  function explainRejection(error: unknown) {
    if (isApiErrorCode(error, PUBLISHER_NAME_ERROR_CODES.duplicateName)) {
      setError("name", { message: t("duplicate"), type: "server" });
      return;
    }
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) {
      setFormError(tForm("errors.gone"));
      return;
    }
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        switch (field) {
          case "countryCode":
            return { message: tForm("errors.invalidValue"), path: field };
          case "foundedYear":
            return { message: t("invalidYear"), path: field };
          case "name":
            return { message: t("invalidName"), path: field };
          case "websiteUrl":
            return { message: t("invalidUrl"), path: field };
          default:
            return null;
        }
      },
    });
    if (!isFullyHandled) setFormError(tForm("errors.fallback"));
  }

  function save(values: EditPublisherFormValues) {
    if (outcome.isUnresolved) return;
    const changes = publisherChanges({ baseline, current: values });
    if (changes.length === 0) return;
    setFormError(null);
    setHasLaterInput(false);
    let confirmed: Nullable<LibraryPublisherDetail> = null;
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) explainRejection(error);
        else toast.error(t("genericError"));
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted }) => {
        toast.success(tToast("updated"));
        if (!isMounted) return;
        if (!isEditedSince) {
          onDone();
          return;
        }
        setBaseline(values);
        setHasLaterInput(true);
      },
      readInput: () => getValues(),
      refreshVerified: () => {
        if (confirmed !== null) void applyUpdatedPublisher(queryClient, confirmed);
      },
      verify: async () => {
        const stored = await readFreshPublisher(details.id);
        confirmed = stored;
        const remaining = publisherChanges({
          baseline: publisherFormValues(stored),
          current: values,
        });
        return !changes.some((field) => remaining.includes(field));
      },
      write: () => updatePublisher.mutateAsync(toPublisherPatch({ changes, values })),
    });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => void handleSubmit(save)(event)}
      ref={formRef}
    >
      <FormDialogBody>
        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="edit-publisher-name" requirement="required">
            {t("name")}
          </FormFieldLabel>
          <Input
            aria-describedby={errors.name ? "edit-publisher-name-error" : undefined}
            aria-invalid={errors.name !== undefined}
            aria-required
            autoComplete="off"
            className="h-10"
            id="edit-publisher-name"
            placeholder={t("namePlaceholder")}
            {...register("name")}
          />
          <FieldError error={errors.name} id="edit-publisher-name-error" />
          {errors.name === undefined ? (
            <>
              <DuplicateNotice
                conflictingPublisher={conflictingPublisher}
                keepsOwnName={keepsOwnName}
              />
              {showLookupUnavailable ? (
                <p className="text-xs text-warning" role="status">
                  {t("lookupUnavailable")}
                </p>
              ) : null}
            </>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="edit-publisher-country" requirement="optional">
            {t("country")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="countryCode"
            render={({ field }) => (
              <CountrySelect
                id="edit-publisher-country"
                labels={{
                  clear: t("countryClear"),
                  empty: t("countryEmpty"),
                  placeholder: t("countryPlaceholder"),
                  search: t("countrySearch"),
                }}
                onChange={field.onChange}
                value={field.value}
              />
            )}
          />
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="edit-publisher-website" requirement="optional">
            {t("website")}
          </FormFieldLabel>
          <Input
            aria-describedby={errors.websiteUrl ? "edit-publisher-website-error" : undefined}
            aria-invalid={errors.websiteUrl !== undefined}
            autoComplete="off"
            className="h-10"
            id="edit-publisher-website"
            inputMode="url"
            maxLength={PUBLISHER_LIMITS.websiteUrlMax}
            placeholder={t("websitePlaceholder")}
            {...register("websiteUrl")}
          />
          <FieldError error={errors.websiteUrl} id="edit-publisher-website-error" />
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="edit-publisher-founded" requirement="optional">
            {t("foundedYear")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="foundedYear"
            render={({ field }) => (
              <YearPicker
                ariaLabel={t("foundedYear")}
                clearLabel={tYearPicker("clear")}
                id="edit-publisher-founded"
                invalid={errors.foundedYear !== undefined}
                max={PUBLISHER_LIMITS.foundedYearMax}
                min={PUBLISHER_LIMITS.foundedYearMin}
                nextLabel={tYearPicker("next")}
                onChange={field.onChange}
                placeholder={t("foundedYearPlaceholder")}
                prevLabel={tYearPicker("prev")}
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.foundedYear} id="edit-publisher-founded-error" />
        </div>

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

function publisherChanges({
  baseline,
  current,
}: {
  baseline: EditPublisherFormValues;
  current: EditPublisherFormValues;
}): PublisherField[] {
  const isChanged: Record<PublisherField, boolean> = {
    countryCode: current.countryCode !== baseline.countryCode,
    foundedYear: current.foundedYear !== baseline.foundedYear,
    name: collapseSpaces(current.name) !== collapseSpaces(baseline.name),
    websiteUrl: current.websiteUrl.trim() !== baseline.websiteUrl.trim(),
  };
  return PUBLISHER_FIELDS.filter((field) => isChanged[field]);
}

function publisherFormValues({
  countryCode,
  foundedYear,
  name,
  websiteUrl,
}: Pick<
  LibraryPublisherDetail,
  "countryCode" | "foundedYear" | "name" | "websiteUrl"
>): EditPublisherFormValues {
  return { countryCode, foundedYear, name, websiteUrl: websiteUrl ?? "" };
}

function toPublisherPatch({
  changes,
  values,
}: {
  changes: readonly PublisherField[];
  values: EditPublisherFormValues;
}): UpdatePublisherInput {
  const isSent = (field: PublisherField) => changes.includes(field);
  return UpdatePublisherInputSchema.parse({
    ...(isSent("countryCode") ? { countryCode: values.countryCode } : {}),
    ...(isSent("foundedYear") ? { foundedYear: values.foundedYear } : {}),
    ...(isSent("name") ? { name: values.name } : {}),
    ...(isSent("websiteUrl") ? { websiteUrl: emptyToNull(values.websiteUrl) } : {}),
  });
}

function useConflictingPublisher({
  name,
  publisherId,
}: {
  name: string;
  publisherId: string;
}): PublisherLookupState {
  const trimmedName = name.trim();
  const debouncedName = useDebouncedValue(trimmedName, PUBLISHER_LOOKUP.debounceMs);
  const {
    data: candidates = [],
    isError,
    isPlaceholderData,
  } = usePublisherDuplicateCandidates({
    excludePublisherId: publisherId,
    name: debouncedName,
  });

  const lookupMatchesName = debouncedName === trimmedName && !isPlaceholderData;

  return {
    conflictingPublisher: lookupMatchesName ? (candidates.find(isReliableMatch) ?? null) : null,
    lookupUnavailable: isError && lookupMatchesName,
  };
}
