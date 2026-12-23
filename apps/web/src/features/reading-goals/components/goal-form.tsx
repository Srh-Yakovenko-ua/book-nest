"use client";

import type {
  CreateReadingGoalInput,
  Nullable,
  ReadingGoalResult,
  ReadingGoalView,
  UpdateReadingGoalInput,
} from "@app/shared";
import type { ReactNode } from "react";

import { READING_GOAL_ERROR_CODES } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { addDays, addYears, endOfYear, parseISO } from "date-fns";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { DatePicker } from "@/components/ui/date-picker";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useProfileTimeZone, useWeekStartsOn } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import {
  applyMappedFieldErrors,
  HTTP_STATUS,
  isApiErrorCode,
  isApiErrorStatus,
} from "@/lib/api-errors";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";
import { dateToIsoDay, isoDayToDate, todayIsoDay } from "@/lib/iso-day";

import type { GoalFormValues } from "../model/goal-form";

import { useConfirmGoalUpdate } from "../api/use-confirm-goal-update";
import { useCreateGoal } from "../api/use-create-goal";
import { useUpdateGoal } from "../api/use-update-goal";
import {
  createGoalFormSchema,
  GOAL_FORM,
  goalFormDefaults,
  hasGoalChanges,
  maxTargetCount,
  toCreateGoalInput,
  toUpdateGoalInput,
} from "../model/goal-form";
import { GoalCreationPreview } from "./goal-creation-preview";
import { GoalDeadlineShortcuts, GoalTargetPresets } from "./goal-form-quick-picks";

const GOAL_FORM_VIEW = {
  calendarYearSpan: 10,
  quickPickUpdate: { shouldDirty: true, shouldTouch: true, shouldValidate: true },
} as const;

const FIELD_ID = {
  deadline: "goal-form-deadline",
  deadlineError: "goal-form-deadline-error",
  name: "goal-form-name",
  nameError: "goal-form-name-error",
  targetCount: "goal-form-target-count",
  targetCountError: "goal-form-target-count-error",
  targetCountHint: "goal-form-target-count-hint",
} as const;

export type GoalFormMode =
  | { goal: ReadingGoalView; kind: "edit" }
  | { kind: "create"; listId: string; previousOutcome: Nullable<ReadingGoalResult> };

export const GOAL_BOOK_COUNT_COPY = {
  create: {
    description: "sourceBooks",
    hint: "targetHint",
    targetMax: "errors.targetMax",
  },
  edit: {
    description: "snapshotBooks",
    hint: "snapshotHint",
    targetMax: "errors.snapshotTargetMax",
  },
} as const satisfies Record<GoalFormMode["kind"], Record<string, string>>;

type GoalFormProps = FormDialogControls & {
  bookCount: number;
  children?: ReactNode;
  listName: Nullable<string>;
  mode: GoalFormMode;
  onCreated?: (goal: ReadingGoalView) => void;
};

export function GoalForm({
  bookCount,
  children,
  listName,
  mode,
  onCancel,
  onCreated,
  onDone,
  onDraftChange,
}: GoalFormProps) {
  const t = useTranslations("goals.form");
  const tErrors = useTranslations("goals.form.errors");
  const tForm = useTranslations("common.form");
  const tToast = useTranslations("goals.toast");
  const createGoal = useCreateGoal();
  const updateGoal = useUpdateGoal();
  const confirmGoalUpdate = useConfirmGoalUpdate();
  const outcome = useSubmissionOutcome();
  const weekStartsOn = useWeekStartsOn();
  const today = todayIsoDay(useProfileTimeZone());
  const todayDate = parseISO(today);
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);
  const [baseline, setBaseline] = useState(() =>
    goalFormDefaults({ bookCount, goal: mode.kind === "edit" ? mode.goal : null }),
  );
  const copy = GOAL_BOOK_COUNT_COPY[mode.kind];
  const targetMaxMessage =
    bookCount > GOAL_FORM.maxTargetCount
      ? tErrors("targetCap", { count: GOAL_FORM.maxTargetCount })
      : t(copy.targetMax, { count: bookCount });

  const form = useForm<GoalFormValues, unknown, GoalFormValues>({
    defaultValues: baseline,
    mode: "onChange",
    resolver: zodResolver(
      createGoalFormSchema({
        bookCount,
        initialDeadline: baseline.deadline,
        messages: {
          deadlinePast: tErrors("deadlinePast"),
          nameHtml: tForm("errors.html"),
          nameMax: tErrors("nameMax", { max: GOAL_FORM.nameMax }),
          required: tErrors("required"),
          targetMax: targetMaxMessage,
          targetMin: tErrors("targetMin"),
          targetWhole: tForm("errors.wholeNumber"),
        },
        today,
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
    setValue,
  } = form;
  const current = { ...baseline, ...useWatch({ control }) };
  const isDirty = hasGoalChanges(toUpdateGoalInput({ initial: baseline, values: current }));
  const isUnchangedEdit = mode.kind === "edit" && !isDirty;
  const explanation = (
    <p className="text-xs leading-relaxed text-muted-foreground">{t("explanation")}</p>
  );

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, READING_GOAL_ERROR_CODES.sourceListInactive)) {
      return tErrors("sourceInactive");
    }
    if (mode.kind === "create" && isApiErrorStatus(error, HTTP_STATUS.conflict)) {
      return tErrors("activeExists");
    }
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tForm("errors.gone");
    const { isFullyHandled } = applyMappedFieldErrors({
      error,
      form,
      targetOf: ({ field }) => {
        switch (field) {
          case "deadline":
            return { message: tErrors("deadlinePast"), path: field };
          case "name":
            return { message: tForm("errors.invalidValue"), path: field };
          case "targetCount":
            return { message: targetMaxMessage, path: field };
          default:
            return null;
        }
      },
    });
    return isFullyHandled ? null : tForm("errors.fallback");
  }

  function reportRejection({ error, isMounted }: { error: unknown; isMounted: boolean }) {
    if (isMounted) setFormError(explainRejection(error));
    else toast.error(tToast("error"));
  }

  function create({ input, listId }: { input: CreateReadingGoalInput; listId: string }) {
    void outcome.submit({
      onRejected: reportRejection,
      onSaved: ({ isMounted, result }) => {
        toast.success(tToast("created"));
        if (!isMounted) return;
        onDone(result === undefined ? undefined : () => onCreated?.(result));
      },
      readInput: () => getValues(),
      refreshVerified: null,
      verify: null,
      write: () => createGoal.mutateAsync({ input, listId }),
    });
  }

  function edit({
    goalId,
    patch,
    values,
  }: {
    goalId: string;
    patch: UpdateReadingGoalInput;
    values: GoalFormValues;
  }) {
    if (!hasGoalChanges(patch)) return;
    void outcome.submit({
      onRejected: reportRejection,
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
      refreshVerified: null,
      verify: () => confirmGoalUpdate({ goalId, patch }),
      write: () => updateGoal.mutateAsync({ goalId, input: patch }),
    });
  }

  function save(values: GoalFormValues) {
    if (outcome.isUnresolved) return;
    setFormError(null);
    setHasLaterInput(false);
    if (mode.kind === "create") {
      create({ input: toCreateGoalInput(values), listId: mode.listId });
      return;
    }
    edit({
      goalId: mode.goal.id,
      patch: toUpdateGoalInput({ initial: baseline, values }),
      values,
    });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => void handleSubmit(save)(event)}
      ref={formRef}
    >
      <FormDialogBody>
        {children}

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor={FIELD_ID.targetCount} requirement="required">
            {t("targetCount")}
          </FormFieldLabel>
          <div className="flex flex-wrap items-center gap-2">
            <Controller
              control={control}
              name="targetCount"
              render={({ field }) => (
                <Input
                  aria-describedby={
                    errors.targetCount ? FIELD_ID.targetCountError : FIELD_ID.targetCountHint
                  }
                  aria-invalid={errors.targetCount !== undefined}
                  aria-required
                  autoComplete="off"
                  className="h-10 w-24"
                  id={FIELD_ID.targetCount}
                  inputMode="numeric"
                  max={maxTargetCount(bookCount)}
                  min={GOAL_FORM.minTargetCount}
                  onBlur={field.onBlur}
                  onChange={(event) =>
                    field.onChange(
                      event.target.value === "" ? Number.NaN : Number(event.target.value),
                    )
                  }
                  onKeyDown={blockNegativeNumberKeys}
                  onPaste={blockNegativeNumberPaste}
                  ref={field.ref}
                  step={1}
                  type="number"
                  value={Number.isNaN(field.value) ? "" : field.value}
                />
              )}
            />
            <GoalTargetPresets
              bookCount={bookCount}
              onSelect={(value) => setValue("targetCount", value, GOAL_FORM_VIEW.quickPickUpdate)}
              value={current.targetCount}
            />
          </div>
          {errors.targetCount ? (
            <FieldError error={errors.targetCount} id={FIELD_ID.targetCountError} />
          ) : (
            <span className="text-xs text-muted-foreground" id={FIELD_ID.targetCountHint}>
              {t(copy.hint, { count: bookCount })}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor={FIELD_ID.deadline} requirement="required">
            {t("deadline")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="deadline"
            render={({ field }) => (
              <DatePicker
                allowFuture
                ariaLabel={t("deadline")}
                className="h-10"
                defaultMonth={todayDate}
                describedBy={errors.deadline ? FIELD_ID.deadlineError : undefined}
                earliestDay={addDays(todayDate, 1)}
                endMonth={endOfYear(addYears(todayDate, GOAL_FORM_VIEW.calendarYearSpan))}
                id={FIELD_ID.deadline}
                invalid={errors.deadline !== undefined}
                onChange={(date) => field.onChange(date ? dateToIsoDay(date) : "")}
                placeholder={t("deadlinePlaceholder")}
                required
                startMonth={todayDate}
                today={todayDate}
                value={isoDayToDate(field.value)}
                weekStartsOn={weekStartsOn}
              />
            )}
          />
          <FieldError error={errors.deadline} id={FIELD_ID.deadlineError} />
          <GoalDeadlineShortcuts
            onSelect={(value) => setValue("deadline", value, GOAL_FORM_VIEW.quickPickUpdate)}
            today={todayDate}
            value={current.deadline}
          />
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor={FIELD_ID.name} requirement="optional">
            {t("name")}
          </FormFieldLabel>
          <Input
            aria-describedby={errors.name ? FIELD_ID.nameError : undefined}
            aria-invalid={errors.name !== undefined}
            autoComplete="off"
            className="h-10"
            id={FIELD_ID.name}
            maxLength={GOAL_FORM.nameMax}
            placeholder={
              listName === null
                ? t("namePlaceholderGeneric")
                : t("namePlaceholder", { name: listName })
            }
            {...register("name")}
          />
          <FieldError error={errors.name} id={FIELD_ID.nameError} />
        </div>

        {mode.kind === "create" ? (
          <GoalCreationPreview
            deadline={current.deadline}
            listId={mode.listId}
            targetCount={current.targetCount}
            today={today}
          >
            {explanation}
          </GoalCreationPreview>
        ) : (
          explanation
        )}

        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isUnchangedEdit ? tForm("noChanges") : undefined}
        isBusy={outcome.isBusy}
        isSubmitDisabled={isUnchangedEdit || outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={mode.kind === "edit" ? tForm("save") : t("submit")}
      />
    </FormDialogForm>
  );
}
