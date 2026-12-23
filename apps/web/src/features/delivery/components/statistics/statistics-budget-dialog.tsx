"use client";

import type { BookBudgetOverview, Currency, Nullable } from "@app/shared";

import { BOOK_BUDGET_RULES, CurrencySchema } from "@app/shared";
import { addYears, endOfYear, format, startOfMonth } from "date-fns";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { MonthPicker } from "@/components/ui/month-picker";
import { Skeleton } from "@/components/ui/skeleton";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useProfileTimeZone } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { dateFnsLocale, parseIsoDay } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";

import type { BudgetAmounts } from "../../model/budget-draft";
import type { StatisticsScopeState } from "../../model/statistics-scope-state";

import { useConfirmBookBudgets, useSaveBookBudgets } from "../../api/use-book-budgets";
import {
  budgetAmountsAt,
  budgetChanges,
  carriesBudgetChanges,
  invalidBudgetCurrencies,
} from "../../model/budget-draft";

const BUDGET_FORM = {
  amountErrorId: (currency: Currency) => `budget-amount-${currency}-error`,
  amountsHintId: "budget-amounts-hint",
  isoFormat: "yyyy-MM-dd",
  monthFieldId: "budget-month",
  monthHintId: "budget-month-hint",
  sentenceFormat: "MMMM yyyy",
  yearsAhead: 5,
} as const;

type BudgetInput = { amounts: Partial<BudgetAmounts>; month: Nullable<string> };

type BudgetScope = StatisticsScopeState<BookBudgetOverview>;

type StatisticsBudgetDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  scope: BudgetScope;
};

export function StatisticsBudgetDialog({ onOpenChange, open, scope }: StatisticsBudgetDialogProps) {
  const t = useTranslations("delivery.statistics.budget.dialog");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame {...frame} description={t("description")} size="compact" title={t("title")}>
      {scope.data === undefined ? (
        <BudgetLoadState scope={scope} />
      ) : (
        <StatisticsBudgetForm {...form} overview={scope.data} scope={scope} />
      )}
    </FormDialogFrame>
  );
}

function BudgetLoadState({ scope }: { scope: BudgetScope }) {
  const t = useTranslations("delivery.statistics.budget");
  const tCommon = useTranslations("common");

  return (
    <FormDialogBody>
      {scope.isInitialError ? (
        <div className="flex flex-col items-start gap-3" role="alert">
          <p className="text-sm text-foreground">{t("loadFailed")}</p>
          <Button onClick={scope.retry} size="sm" type="button" variant="secondary">
            {tCommon("retry")}
          </Button>
        </div>
      ) : (
        <div aria-busy className="flex flex-col gap-2">
          {CurrencySchema.options.map((currency) => (
            <Skeleton className="h-10 w-full rounded-lg" key={currency} />
          ))}
        </div>
      )}
    </FormDialogBody>
  );
}

function StatisticsBudgetForm({
  onCancel,
  onDone,
  onDraftChange,
  overview,
  scope,
}: FormDialogControls & { overview: BookBudgetOverview; scope: BudgetScope }) {
  const t = useTranslations("delivery.statistics.budget.dialog");
  const tForm = useTranslations("common.form");
  const locale = useLocale();
  const saveBudgets = useSaveBookBudgets();
  const confirmBudgets = useConfirmBookBudgets();
  const outcome = useSubmissionOutcome();
  const today = parseIsoDay(todayIsoDay(useProfileTimeZone()));
  const currentMonth = toMonthStartIso(today);
  const formRef = useRef<HTMLFormElement>(null);
  const latestInputRef = useRef<BudgetInput>({ amounts: {}, month: null });
  const [baseline, setBaseline] = useState(overview);
  const [typedAmounts, setTypedAmounts] = useState<Partial<BudgetAmounts>>({});
  const [pickedMonth, setPickedMonth] = useState<Nullable<string>>(null);
  const [attempt, setAttempt] = useState(0);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasLaterInput, setHasLaterInput] = useState(false);

  const month = pickedMonth ?? currentMonth;
  const amounts = { ...budgetAmountsAt({ month, overview: baseline }), ...typedAmounts };
  const changes = budgetChanges({ amounts, month, overview: baseline });
  const invalidCurrencies = invalidBudgetCurrencies(amounts);
  const shownInvalid = attempt === 0 ? [] : invalidCurrencies;
  const isDirty = changes.length > 0;
  const isSubmitDisabled = !isDirty || outcome.isUnresolved;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt, containerRef: formRef, isBusy: outcome.isBusy });

  function pickMonth(next: string) {
    latestInputRef.current = { ...latestInputRef.current, month: next };
    setPickedMonth(next);
  }

  function typeAmount({ currency, value }: { currency: Currency; value: string }) {
    const next = { ...latestInputRef.current.amounts, [currency]: value };
    latestInputRef.current = { ...latestInputRef.current, amounts: next };
    setTypedAmounts(next);
  }

  function submit() {
    if (isSubmitDisabled) return;
    setFormError(null);
    setHasLaterInput(false);
    setAttempt((count) => count + 1);
    if (invalidCurrencies.length > 0) return;

    let confirmedOverview = baseline;
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (!isMounted) {
          toast.error(t("failed"));
          return;
        }
        setFormError(
          isApiErrorStatus(error, HTTP_STATUS.conflict) ? tForm("errors.conflict") : t("failed"),
        );
      },
      onSaved: ({ hasLaterInput: isEditedSince, isMounted }) => {
        toast.success(t("saved"));
        if (!isMounted) return;
        if (!isEditedSince) {
          onDone();
          return;
        }
        setBaseline(confirmedOverview);
        setHasLaterInput(true);
      },
      readInput: () => latestInputRef.current,
      refreshVerified: null,
      verify: () =>
        confirmBudgets((saved) => {
          confirmedOverview = saved;
          return carriesBudgetChanges({ changes, month, overview: saved });
        }),
      write: () => saveBudgets.mutateAsync({ changes, effectiveFromMonth: month }),
    });
  }

  return (
    <FormDialogForm isBusy={outcome.isBusy} onSubmit={submit} ref={formRef}>
      <FormDialogBody>
        <RefetchErrorBanner
          message={tForm("errors.refetch")}
          state={
            scope.isRefetchError ? { isRetrying: scope.isRefreshing, onRetry: scope.retry } : null
          }
        />

        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-2 text-sm font-medium text-ink">{t("amounts")}</legend>
          {CurrencySchema.options.map((currency) => {
            const isInvalid = shownInvalid.includes(currency);
            return (
              <div className="flex flex-col gap-1.5" key={currency}>
                <InputGroup className="h-10 max-sm:h-11">
                  <InputGroupAddon className="pr-2.5">
                    <span className="text-xs font-semibold tracking-wide text-muted-foreground">
                      {currency}
                    </span>
                  </InputGroupAddon>
                  <InputGroupInput
                    aria-describedby={
                      isInvalid ? BUDGET_FORM.amountErrorId(currency) : BUDGET_FORM.amountsHintId
                    }
                    aria-invalid={isInvalid}
                    aria-label={t("amount", { currency })}
                    className="[appearance:textfield] tabular-nums max-sm:text-base [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    inputMode="decimal"
                    min={BOOK_BUDGET_RULES.monthlyAmountMin}
                    onChange={(event) => {
                      const { value } = event.target;
                      typeAmount({ currency, value });
                    }}
                    placeholder={t("notConfigured")}
                    step="0.01"
                    type="number"
                    value={amounts[currency]}
                  />
                </InputGroup>
                {isInvalid ? (
                  <FieldError
                    error={{ message: t("invalidAmount", { currency }) }}
                    id={BUDGET_FORM.amountErrorId(currency)}
                  />
                ) : null}
              </div>
            );
          })}
          <p className="text-xs text-muted-foreground" id={BUDGET_FORM.amountsHintId}>
            {t("amountsHint")}
          </p>
        </fieldset>

        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <FormFieldLabel htmlFor={BUDGET_FORM.monthFieldId}>{t("effectiveFrom")}</FormFieldLabel>
          <MonthPicker
            ariaLabel={t("effectiveFrom")}
            describedBy={BUDGET_FORM.monthHintId}
            id={BUDGET_FORM.monthFieldId}
            max={toMonthStartIso(endOfYear(addYears(today, BUDGET_FORM.yearsAhead)))}
            min={currentMonth}
            nextYearLabel={t("nextYear")}
            onChange={pickMonth}
            previousYearLabel={t("previousYear")}
            value={month}
          />
          <div
            className="flex items-start gap-2 rounded-md border border-info/30 bg-info-soft/60 px-3 py-2 text-xs text-info"
            id={BUDGET_FORM.monthHintId}
            role="status"
          >
            <UiIcon aria-hidden className="mt-px shrink-0" name="info" size={14} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="font-medium">
                {t("appliesFrom", {
                  month: format(parseIsoDay(month), BUDGET_FORM.sentenceFormat, {
                    locale: dateFnsLocale(locale),
                  }),
                })}
              </p>
              <p>{t("earlierMonthsKeep")}</p>
            </div>
          </div>
        </div>

        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasLaterInput ? <FormBanner variant="success">{tForm("laterInput")}</FormBanner> : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isDirty ? undefined : tForm("noChanges")}
        isBusy={outcome.isBusy}
        isSubmitDisabled={isSubmitDisabled}
        onCancel={onCancel}
        submitLabel={t("save")}
      />
    </FormDialogForm>
  );
}

function toMonthStartIso(date: Date): string {
  return format(startOfMonth(date), BUDGET_FORM.isoFormat);
}
