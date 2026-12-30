"use client";

import type { BookOrderView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { DELIVERY_ERROR_CODES, ORDER_FINANCIAL_MESSAGES } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { StoreAutocomplete } from "@/features/books/components/store-autocomplete";
import { useDeliveryErrorText } from "@/features/books/hooks/use-delivery-error-text";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useDialogReturnFocus } from "@/hooks/use-dialog-return-focus";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useFieldIssueMessages } from "@/hooks/use-localized-resolver";
import { applyMappedFieldErrors, isApiErrorCode } from "@/lib/api-errors";
import { isPatchSaved } from "@/lib/is-patch-saved";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { OrderDraft } from "../model/create-book-order-draft";

import { useUpdateOrder } from "../api/use-order-shipment-actions";
import { useReadFreshOrder } from "../api/use-read-fresh-order";
import { useDeliverySubmission } from "../hooks/use-delivery-submission";
import { formatMoney } from "../model/money-format";
import {
  buildEditOrderSchema,
  hasOrderAmounts,
  isOrderDraftField,
  isTotalCalculated,
  orderFinancials,
  orderFormValues,
  orderPatch,
  touchesMoney,
} from "../model/order-patch";
import { DeliveryFormNotices } from "./delivery-form-notices";
import {
  CurrencyField,
  Field,
  FreeOrderField,
  invalidProps,
  LabeledDateField,
  MoneyField,
  NoteField,
  SummaryRow,
  TextField,
} from "./order-dialog-parts";

const EDIT_ORDER = {
  ids: {
    currency: "edit-order-currency",
    deliveryPrice: "edit-order-delivery-price",
    discount: "edit-order-discount",
    note: "edit-order-note",
    orderDate: "edit-order-date",
    orderNumber: "edit-order-number",
    storeName: "edit-order-store",
    totalAmount: "edit-order-total",
  },
  money: ["currency", "deliveryPrice", "discount", "totalAmount"],
} as const;

type EditOrderFormProps = FormDialogControls & {
  order: BookOrderView;
  refetchError: Nullable<RefetchErrorState>;
};

export function EditOrderForm({
  onCancel,
  onDone,
  onDraftChange,
  order: currentOrder,
  refetchError,
}: EditOrderFormProps) {
  const t = useTranslations("delivery.manage");
  const tErrors = useTranslations("books.details.delivery.errors");
  const tForm = useTranslations("common.form");
  const locale = useLocale();
  const messages = useFieldIssueMessages();
  const deliveryErrorText = useDeliveryErrorText();
  const formRef = useRef<HTMLFormElement>(null);
  const [order] = useState(currentOrder);
  const [baseline, setBaseline] = useState(() => orderFormValues(order));
  const [isFreePromptOpen, setFreePromptOpen] = useState(false);
  const returnFocusToFree = useDialogReturnFocus({ open: isFreePromptOpen });
  const updateOrder = useUpdateOrder(order.id);
  const readFreshOrder = useReadFreshOrder();
  const submission = useDeliverySubmission({ onDone });
  const itemPrices = order.items.map(({ price }) => price);

  const {
    clearErrors,
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    setError,
    setValue,
  } = useForm<OrderDraft>({
    defaultValues: baseline,
    resolver: zodResolver(
      buildEditOrderSchema({
        baseline,
        itemPrices,
        texts: {
          currencyRequired: t("currencyRequired"),
          messages,
          negativeTotal: t("negativeTotal"),
          orderDateFuture: tErrors("orderDateFuture"),
          positiveTotal: t("positiveTotal"),
          storeRequired: tErrors("storeNameRequired"),
          totalRequired: t("totalRequired"),
        },
      }),
    ),
    shouldFocusError: false,
  });
  const current = { ...baseline, ...useWatch({ control }) };
  const patch = orderPatch({ baseline, current, itemPrices });
  const isDirty = Object.keys(patch).length > 0;
  const { isFree } = current;
  const hasCalculatedTotal = isTotalCalculated(itemPrices);
  const { error: financialError, summary } = orderFinancials({ itemPrices, order: current });
  const discountError =
    errors.discount?.message ??
    (touchesMoney(patch) && financialError === ORDER_FINANCIAL_MESSAGES.negativeTotal
      ? t("negativeTotal")
      : undefined);
  const currency = current.currency === "" ? null : current.currency;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: submission.isBusy,
    isUnresolved: submission.isUnresolved,
  });
  useInvalidFieldFocus({
    attempt: submitCount,
    containerRef: formRef,
    isBusy: submission.isBusy,
  });

  function changeFree(next: boolean) {
    const hasPrices = itemPrices.some((price) => price !== null);
    if (next && (hasOrderAmounts(getValues()) || (hasPrices && !baseline.isFree))) {
      setFreePromptOpen(true);
      return;
    }
    applyFree(next);
  }

  function applyFree(next: boolean) {
    setValue("isFree", next);
    if (next) {
      setValue("deliveryPrice", "");
      setValue("discount", "");
      setValue("totalAmount", "");
    }
    clearErrors([...EDIT_ORDER.money]);
  }

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, DELIVERY_ERROR_CODES.expectedBeforeOrderDate)) {
      setError("orderDate", { message: deliveryErrorText(error), type: "server" });
      return null;
    }
    const { isFullyHandled } = applyMappedFieldErrors<OrderDraft>({
      error,
      form: { setError },
      targetOf: ({ field }) =>
        isOrderDraftField(field) && isFieldShown(field)
          ? { message: tForm("errors.invalidValue"), path: field }
          : null,
    });
    return isFullyHandled ? null : deliveryErrorText(error);
  }

  function isFieldShown(field: keyof OrderDraft): boolean {
    if (field === "isFree") return false;
    if (field === "totalAmount") return !isFree && !hasCalculatedTotal;
    return !isFree || (field !== "deliveryPrice" && field !== "discount");
  }

  function save(values: OrderDraft) {
    const payload = orderPatch({ baseline, current: values, itemPrices });
    if (Object.keys(payload).length === 0) return;
    submission.save({
      announce: ({ result }) =>
        linkSavedToast({ toastId: toast.success(t("orderUpdated")), write: result }),
      explain: explainRejection,
      onLaterInput: () => setBaseline(values),
      readInput: () => getValues(),
      verify: async () => isPatchSaved({ patch: payload, record: await readFreshOrder(order.id) }),
      write: () => updateOrder.mutateAsync(payload),
    });
  }

  const isSubmitDisabled = !isDirty || submission.isUnresolved;

  return (
    <FormDialogForm
      isBusy={submission.isBusy}
      onSubmit={(event) => {
        if (!isSubmitDisabled) void handleSubmit(save)(event);
      }}
      ref={formRef}
    >
      <FormDialogBody>
        <RefetchErrorBanner message={tForm("errors.refetch")} state={refetchError} />
        <div className="flex flex-col gap-5">
          <Group title={t("orderSection")}>
            <Field
              error={errors.storeName?.message}
              id={EDIT_ORDER.ids.storeName}
              label={t("store")}
              required
            >
              <Controller
                control={control}
                name="storeName"
                render={({ field }) => (
                  <StoreAutocomplete
                    describedBy={
                      invalidProps({
                        error: errors.storeName?.message,
                        id: EDIT_ORDER.ids.storeName,
                      })["aria-describedby"]
                    }
                    id={EDIT_ORDER.ids.storeName}
                    invalid={errors.storeName !== undefined}
                    label={t("store")}
                    onChange={field.onChange}
                    placeholder={t("storePlaceholder")}
                    required
                    value={field.value}
                  />
                )}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={control}
                name="orderNumber"
                render={({ field }) => (
                  <TextField
                    error={errors.orderNumber?.message}
                    id={EDIT_ORDER.ids.orderNumber}
                    label={t("orderNumber")}
                    onChange={field.onChange}
                    value={field.value}
                  />
                )}
              />
              <Controller
                control={control}
                name="orderDate"
                render={({ field }) => (
                  <LabeledDateField
                    error={errors.orderDate?.message}
                    id={EDIT_ORDER.ids.orderDate}
                    label={t("orderDate")}
                    onChange={field.onChange}
                    value={field.value}
                  />
                )}
              />
            </div>
            <Controller
              control={control}
              name="note"
              render={({ field }) => (
                <NoteField
                  error={errors.note?.message}
                  id={EDIT_ORDER.ids.note}
                  label={t("note")}
                  onChange={field.onChange}
                  value={field.value}
                />
              )}
            />
          </Group>

          <Group title={t("costSection")}>
            <FreeOrderField
              checked={isFree}
              hint={t("freeHint")}
              label={t("free")}
              onChange={changeFree}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={control}
                name="currency"
                render={({ field }) => (
                  <CurrencyField
                    error={errors.currency?.message}
                    id={EDIT_ORDER.ids.currency}
                    label={t("currency")}
                    onChange={field.onChange}
                    placeholder={t("currencyPlaceholder")}
                    value={field.value}
                  />
                )}
                rules={{ deps: [...EDIT_ORDER.money] }}
              />
              {isFree || hasCalculatedTotal ? null : (
                <Controller
                  control={control}
                  name="totalAmount"
                  render={({ field }) => (
                    <MoneyField
                      error={errors.totalAmount?.message}
                      id={EDIT_ORDER.ids.totalAmount}
                      label={t("total")}
                      onChange={field.onChange}
                      required
                      value={field.value}
                    />
                  )}
                  rules={{ deps: [...EDIT_ORDER.money] }}
                />
              )}
              {isFree ? null : (
                <>
                  <Controller
                    control={control}
                    name="deliveryPrice"
                    render={({ field }) => (
                      <MoneyField
                        error={errors.deliveryPrice?.message}
                        id={EDIT_ORDER.ids.deliveryPrice}
                        label={t("deliveryPrice")}
                        onChange={field.onChange}
                        value={field.value}
                      />
                    )}
                    rules={{ deps: [...EDIT_ORDER.money] }}
                  />
                  <Controller
                    control={control}
                    name="discount"
                    render={({ field }) => (
                      <MoneyField
                        error={discountError}
                        id={EDIT_ORDER.ids.discount}
                        label={t("discount")}
                        onChange={field.onChange}
                        value={field.value}
                      />
                    )}
                    rules={{ deps: [...EDIT_ORDER.money] }}
                  />
                </>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {isFree
                ? t("freeSummary")
                : hasCalculatedTotal
                  ? t("calculatedTotalHint")
                  : t("manualTotalHint")}
            </p>
            {!isFree && hasCalculatedTotal ? (
              <div className="grid gap-1.5 rounded-lg bg-secondary/30 px-3 py-2.5 text-sm">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {t("summary")}
                </p>
                <SummaryRow
                  label={t("itemsSubtotal")}
                  value={formatMoney({ amount: summary.itemsSubtotal, currency, locale })}
                />
                <SummaryRow
                  label={t("deliverySummary")}
                  value={formatMoney({ amount: summary.deliveryPrice, currency, locale })}
                />
                <SummaryRow
                  label={t("discountSummary")}
                  value={formatMoney({ amount: summary.discount, currency, locale })}
                />
                <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-border pt-2">
                  <span className="font-semibold text-ink">{t("paidTotal")}</span>
                  <span className="font-heading text-lg font-semibold text-ink tabular-nums">
                    {formatMoney({ amount: summary.effectiveTotalAmount ?? 0, currency, locale })}
                  </span>
                </div>
              </div>
            ) : null}
          </Group>
        </div>
        <DeliveryFormNotices submission={submission} />
      </FormDialogBody>
      <FormDialogFooter
        hint={isDirty ? undefined : tForm("noChanges")}
        isBusy={submission.isBusy}
        isSubmitDisabled={isSubmitDisabled}
        onCancel={onCancel}
        submitLabel={tForm("save")}
      />
      <DiscardChangesDialog
        cancelLabel={tForm("branch.cancel")}
        confirmLabel={tForm("branch.confirm")}
        description={tForm("branch.freeDelivery.description")}
        onCloseAutoFocus={returnFocusToFree}
        onConfirm={() => applyFree(true)}
        onOpenChange={setFreePromptOpen}
        open={isFreePromptOpen}
        title={tForm("branch.freeDelivery.title")}
      />
    </FormDialogForm>
  );
}

function Group({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="grid gap-4 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <h3 className="font-sans text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
  );
}
