"use client";

import type { BookView, DeliveryView, Nullable } from "@app/shared";

import { DELIVERY_ERROR_CODES, DELIVERY_INPUT_LIMITS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { DateField } from "@/components/date-field";
import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { FormAdditionalOptions } from "@/components/form-additional-options";
import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useProfileTimeZone } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors, isApiErrorCode } from "@/lib/api-errors";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";
import { formatNumber } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { DeliveryFormValues } from "../model/delivery-form";

import { useReadFreshBook } from "../api/use-book";
import { useBookMutationSync } from "../api/use-book-mutation-sync";
import { useCreateDelivery, useUpdateDelivery } from "../api/use-delivery";
import { useDeliveryErrorText } from "../hooks/use-delivery-error-text";
import {
  buildDeliverySchema,
  deliveryFormDefaults,
  deliveryFormPatch,
  isDeliveryFormField,
  isDeliverySaved,
  toCreateDeliveryPayload,
} from "../model/delivery-form";
import { STORE_SOURCE_CURRENCIES } from "../model/store-source";
import { DeliveryServiceAutocomplete } from "./delivery-service-autocomplete";
import { StoreAutocomplete } from "./store-autocomplete";

const FREE_FIELD_ID = "delivery-free";

type DeliveryFormProps = FormDialogControls & {
  book: BookView;
  delivery: Nullable<DeliveryView>;
  onSuccess?: () => void;
};

export function DeliveryForm({
  book,
  delivery: currentDelivery,
  onCancel,
  onDone,
  onDraftChange,
  onSuccess,
}: DeliveryFormProps) {
  const locale = useLocale();
  const t = useTranslations("books.details.delivery");
  const tErrors = useTranslations("books.details.delivery.errors");
  const tForm = useTranslations("common.form");
  const deliveryErrorText = useDeliveryErrorText();
  const createDelivery = useCreateDelivery();
  const updateDelivery = useUpdateDelivery();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const today = todayIsoDay(useProfileTimeZone());
  const [delivery, setDelivery] = useState(currentDelivery);
  const [savedValues, setSavedValues] = useState(() =>
    delivery === null ? null : deliveryFormDefaults({ delivery, today }),
  );
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);
  const [isFreePromptOpen, setFreePromptOpen] = useState(false);
  const baseline = savedValues ?? deliveryFormDefaults({ delivery: null, today });

  const {
    clearErrors,
    control,
    formState: { errors, submitCount },
    getFieldState,
    getValues,
    handleSubmit,
    register,
    resetField,
    setError,
    setValue,
  } = useForm<DeliveryFormValues>({
    defaultValues: baseline,
    mode: "onTouched",
    resolver: zodResolver(
      buildDeliverySchema({
        messages: {
          dateInvalid: tErrors("dateInvalid"),
          expectedBeforeOrder: tErrors("expectedBeforeOrder"),
          html: tForm("errors.html"),
          noteMax: tErrors("noteMax", { max: DELIVERY_INPUT_LIMITS.noteMax }),
          orderDateFuture: tErrors("orderDateFuture"),
          orderDateRequired: tErrors("orderDateRequired"),
          orderNumberMax: tErrors("orderNumberMax", { max: DELIVERY_INPUT_LIMITS.orderNumberMax }),
          price: tErrors("price"),
          priceMax: tErrors("priceMax", {
            max: formatNumber(DELIVERY_INPUT_LIMITS.priceMax, locale),
          }),
          priceRequired: tErrors("priceRequired"),
          serviceMax: tErrors("serviceMax", { max: DELIVERY_INPUT_LIMITS.serviceMax }),
          serviceMin: tErrors("serviceMin", { min: DELIVERY_INPUT_LIMITS.serviceMin }),
          storeNameMax: tErrors("storeNameMax", { max: DELIVERY_INPUT_LIMITS.storeNameMax }),
          storeNameRequired: tErrors("storeNameRequired"),
          trackingNumberMax: tErrors("trackingNumberMax", {
            max: DELIVERY_INPUT_LIMITS.trackingNumberMax,
          }),
          trackingUrl: tErrors("trackingUrl"),
          trackingUrlMax: tErrors("trackingUrlMax", { max: DELIVERY_INPUT_LIMITS.trackingUrlMax }),
        },
        saved: savedValues,
        today,
      }),
    ),
    shouldFocusError: false,
  });
  const current = { ...baseline, ...useWatch({ control }) };
  const { isFree } = current;
  const isEdit = delivery !== null;
  const isDirty = deliveryFormPatch({ baseline, current }) !== null;
  const isUnchangedEdit = isEdit && !isDirty;
  const isSubmitDisabled = isUnchangedEdit || outcome.isUnresolved;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  useEffect(() => {
    if (isEdit || getFieldState("orderDate").isDirty || getValues("orderDate") === today) return;
    resetField("orderDate", { defaultValue: today });
  }, [getFieldState, getValues, isEdit, resetField, today]);

  function changeFree(next: boolean) {
    if (next && getValues("price").trim() !== "") {
      setFreePromptOpen(true);
      return;
    }
    applyFree(next);
  }

  function applyFree(next: boolean) {
    setValue("isFree", next);
    if (next) setValue("price", "");
    clearErrors("price");
  }

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, DELIVERY_ERROR_CODES.expectedBeforeOrderDate)) {
      setError("expectedDeliveryDate", { message: deliveryErrorText(error), type: "server" });
      return null;
    }
    const { isFullyHandled } = applyMappedFieldErrors<DeliveryFormValues>({
      error,
      form: { setError },
      targetOf: ({ field }) =>
        isDeliveryFormField(field) && field !== "isFree"
          ? { message: tForm("errors.invalidValue"), path: field }
          : null,
    });
    return isFullyHandled ? null : deliveryErrorText(error);
  }

  function toRequest(values: DeliveryFormValues) {
    if (delivery === null) {
      const payload = toCreateDeliveryPayload(values);
      return { payload, write: () => createDelivery.mutateAsync({ id: book.id, payload }) };
    }
    const payload = deliveryFormPatch({ baseline, current: values });
    if (payload === null) return null;
    return {
      payload,
      write: () => updateDelivery.mutateAsync({ deliveryId: delivery.id, id: book.id, payload }),
    };
  }

  function save(values: DeliveryFormValues) {
    const request = toRequest(values);
    if (request === null) return;
    setFormError(null);
    setHasUnsavedLaterInput(false);
    let confirmedDelivery = delivery;
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error));
        else toast.error(deliveryErrorText(error));
      },
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        if (!isMounted) {
          linkSavedToast({ toastId: toast.success(tForm("changesSaved")), write: result });
          return;
        }
        if (hasLaterInput) {
          setDelivery(confirmedDelivery);
          setSavedValues(values);
          setHasUnsavedLaterInput(true);
          return;
        }
        onSuccess?.();
        onDone();
      },
      readInput: () => getValues(),
      refreshVerified: () => syncBook(book),
      verify: async () => {
        const { active } = (await readFreshBook(book.id)).delivery;
        if (delivery !== null && active?.id !== delivery.id) return false;
        confirmedDelivery = active;
        return isDeliverySaved({ delivery: active, payload: request.payload });
      },
      write: request.write,
    });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => {
        if (!isSubmitDisabled) void handleSubmit(save)(event);
      }}
      ref={formRef}
    >
      <FormDialogBody>
        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="delivery-store-name" requirement="required">
            {t("form.storeName")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="storeName"
            render={({ field }) => (
              <StoreAutocomplete
                describedBy={errors.storeName ? "delivery-store-name-error" : undefined}
                id="delivery-store-name"
                invalid={errors.storeName !== undefined}
                label={t("form.storeName")}
                onChange={field.onChange}
                placeholder={t("form.storeNamePlaceholder")}
                required
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.storeName} id="delivery-store-name-error" />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <FormFieldLabel htmlFor="delivery-order-date" requirement="required">
              {t("form.orderDate")}
            </FormFieldLabel>
            <Controller
              control={control}
              name="orderDate"
              render={({ field }) => (
                <DateField
                  ariaLabel={t("form.orderDate")}
                  className="h-10 max-sm:h-11"
                  describedBy={errors.orderDate ? "delivery-order-date-error" : undefined}
                  id="delivery-order-date"
                  invalid={errors.orderDate !== undefined}
                  onChange={(next) => field.onChange(next ?? "")}
                  placeholder={t("form.datePlaceholder")}
                  required
                  today={today}
                  value={field.value}
                />
              )}
            />
            <FieldError error={errors.orderDate} id="delivery-order-date-error" />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <FormFieldLabel htmlFor="delivery-expected-date" requirement="optional">
              {t("form.expectedDeliveryDate")}
            </FormFieldLabel>
            <Controller
              control={control}
              name="expectedDeliveryDate"
              render={({ field }) => (
                <DateField
                  allowFuture
                  ariaLabel={t("form.expectedDeliveryDate")}
                  className="h-10 max-sm:h-11"
                  describedBy={
                    errors.expectedDeliveryDate ? "delivery-expected-date-error" : undefined
                  }
                  id="delivery-expected-date"
                  invalid={errors.expectedDeliveryDate !== undefined}
                  onChange={(next) => field.onChange(next ?? "")}
                  placeholder={t("form.datePlaceholder")}
                  today={today}
                  value={field.value}
                />
              )}
            />
            <FieldError error={errors.expectedDeliveryDate} id="delivery-expected-date-error" />
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <FormFieldLabel htmlFor="delivery-price" requirement={isFree ? undefined : "required"}>
              {t("form.price")}
            </FormFieldLabel>
            <Input
              aria-describedby={errors.price ? "delivery-price-error" : undefined}
              aria-invalid={errors.price !== undefined}
              className="h-10"
              disabled={isFree}
              id="delivery-price"
              inputMode="decimal"
              min={DELIVERY_INPUT_LIMITS.priceMin}
              onKeyDown={blockNegativeNumberKeys}
              onPaste={blockNegativeNumberPaste}
              placeholder="0"
              step="0.01"
              type="number"
              {...register("price")}
            />
            <FieldError error={errors.price} id="delivery-price-error" />
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-32">
            <Label htmlFor="delivery-currency">{t("form.currency")}</Label>
            <Controller
              control={control}
              name="currency"
              render={({ field }) => (
                <Select disabled={isFree} onValueChange={field.onChange} value={field.value}>
                  <SelectTrigger
                    aria-describedby={errors.currency ? "delivery-currency-error" : undefined}
                    aria-invalid={errors.currency !== undefined}
                    className="h-10 w-full data-[size=default]:h-10"
                    id="delivery-currency"
                  >
                    <SelectValue placeholder={t("form.currencyPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {STORE_SOURCE_CURRENCIES.map((currency) => (
                      <SelectItem key={currency} value={currency}>
                        {currency}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError error={errors.currency} id="delivery-currency-error" />
          </div>
        </div>

        <Label
          className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 font-normal"
          htmlFor={FREE_FIELD_ID}
        >
          <Checkbox
            checked={isFree}
            className="mt-0.5"
            id={FREE_FIELD_ID}
            onCheckedChange={(checked) => changeFree(checked === true)}
          />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-medium text-ink">{t("form.free")}</span>
            <span className="text-xs text-muted-foreground">{t("form.freeHint")}</span>
          </span>
        </Label>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="delivery-service" requirement="optional">
            {t("form.deliveryService")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="deliveryService"
            render={({ field }) => (
              <DeliveryServiceAutocomplete
                describedBy={errors.deliveryService ? "delivery-service-error" : undefined}
                id="delivery-service"
                invalid={errors.deliveryService !== undefined}
                label={t("form.deliveryService")}
                onChange={field.onChange}
                placeholder={t("form.deliveryServicePlaceholder")}
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.deliveryService} id="delivery-service-error" />
        </div>

        <FormAdditionalOptions
          isInitiallyOpen={[
            baseline.note,
            baseline.orderNumber,
            baseline.trackingNumber,
            baseline.trackingUrl,
          ].some((value) => value !== "")}
          needsAttention={[
            errors.note,
            errors.orderNumber,
            errors.trackingNumber,
            errors.trackingUrl,
          ].some((error) => error !== undefined)}
        >
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <FormFieldLabel htmlFor="delivery-order-number" requirement="optional">
                {t("form.orderNumber")}
              </FormFieldLabel>
              <Input
                aria-describedby={errors.orderNumber ? "delivery-order-number-error" : undefined}
                aria-invalid={errors.orderNumber !== undefined}
                autoComplete="off"
                className="h-10"
                id="delivery-order-number"
                placeholder={t("form.orderNumberPlaceholder")}
                {...register("orderNumber")}
              />
              <FieldError error={errors.orderNumber} id="delivery-order-number-error" />
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <FormFieldLabel htmlFor="delivery-tracking-number" requirement="optional">
                {t("form.trackingNumber")}
              </FormFieldLabel>
              <Input
                aria-describedby={
                  errors.trackingNumber ? "delivery-tracking-number-error" : undefined
                }
                aria-invalid={errors.trackingNumber !== undefined}
                autoComplete="off"
                className="h-10"
                id="delivery-tracking-number"
                placeholder={t("form.trackingNumberPlaceholder")}
                {...register("trackingNumber")}
              />
              <FieldError error={errors.trackingNumber} id="delivery-tracking-number-error" />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <FormFieldLabel htmlFor="delivery-tracking-url" requirement="optional">
              {t("form.trackingUrl")}
            </FormFieldLabel>
            <Input
              aria-describedby={errors.trackingUrl ? "delivery-tracking-url-error" : undefined}
              aria-invalid={errors.trackingUrl !== undefined}
              autoComplete="off"
              className="h-10"
              id="delivery-tracking-url"
              inputMode="url"
              placeholder={t("form.trackingUrlPlaceholder")}
              {...register("trackingUrl")}
            />
            <FieldError error={errors.trackingUrl} id="delivery-tracking-url-error" />
          </div>

          <div className="flex flex-col gap-2">
            <FormFieldLabel htmlFor="delivery-note" requirement="optional">
              {t("form.note")}
            </FormFieldLabel>
            <Textarea
              aria-describedby={
                errors.note ? "delivery-note-error delivery-note-counter" : "delivery-note-counter"
              }
              aria-invalid={errors.note !== undefined}
              id="delivery-note"
              maxLength={DELIVERY_INPUT_LIMITS.noteMax}
              placeholder={t("form.notePlaceholder")}
              {...register("note")}
            />
            <div className="flex items-center justify-between gap-2">
              <FieldError error={errors.note} id="delivery-note-error" />
              <span
                className="ml-auto text-xs text-muted-foreground tabular-nums"
                id="delivery-note-counter"
              >
                {current.note.length}/{DELIVERY_INPUT_LIMITS.noteMax}
              </span>
            </div>
          </div>
        </FormAdditionalOptions>

        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasUnsavedLaterInput ? (
          <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
        ) : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isUnchangedEdit ? tForm("noChanges") : undefined}
        isBusy={outcome.isBusy}
        isSubmitDisabled={isSubmitDisabled}
        onCancel={onCancel}
        submitLabel={isEdit ? tForm("save") : t("form.createSubmit")}
      />

      <DiscardChangesDialog
        cancelLabel={tForm("branch.cancel")}
        confirmLabel={tForm("branch.confirm")}
        description={tForm("branch.freeDelivery.description")}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById(FREE_FIELD_ID)?.focus();
        }}
        onConfirm={() => applyFree(true)}
        onOpenChange={setFreePromptOpen}
        open={isFreePromptOpen}
        title={tForm("branch.freeDelivery.title")}
      />
    </FormDialogForm>
  );
}
