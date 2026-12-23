"use client";

import type { BestOfferView, BookStoreLinkView, BookView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { DELIVERY_ERROR_CODES, DELIVERY_INPUT_LIMITS } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { DateField } from "@/components/date-field";
import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import {
  hasTypedStorePrice,
  isDeliverySaved,
  StoreSourceFields,
  toStoreSourceDefaults,
  toStoreSourcePrice,
  useCreateDelivery,
  useDeliveryErrorText,
  useReadFreshBook,
} from "@/features/books";
import { useBookMutationSync } from "@/features/books/api/use-book-mutation-sync";
import { useProfileTimeZone } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors, isApiErrorCode } from "@/lib/api-errors";
import { formatNumber } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { findBestOfferLinkId } from "../model/best-offer-link";
import {
  buildOrderDeliveryPayload,
  buildOrderDeliverySchema,
  isOrderDeliveryDirty,
  type OrderDeliveryValues,
} from "../model/order-delivery-form";

const FREE_FIELD_ID = "order-delivery-free";

type OrderDeliveryFormProps = FormDialogControls & {
  bestOffer: Nullable<BestOfferView>;
  book: BookView;
  renderFields: (fields: ReactNode) => ReactNode;
  storeLinks: BookStoreLinkView[];
};

export function OrderDeliveryForm({
  bestOffer,
  book,
  onCancel,
  onDone,
  onDraftChange,
  renderFields,
  storeLinks,
}: OrderDeliveryFormProps) {
  const locale = useLocale();
  const t = useTranslations("booksToBuy.statusDialog.ordered");
  const tConfirm = useTranslations("books.details.ownership.buyConfirm");
  const tDelivery = useTranslations("books.details.delivery");
  const tErrors = useTranslations("books.details.delivery.errors");
  const tForm = useTranslations("common.form");
  const tOwnershipErrors = useTranslations("books.details.ownership.errors");
  const createDelivery = useCreateDelivery();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync();
  const deliveryErrorText = useDeliveryErrorText();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);
  const [isFreePromptOpen, setFreePromptOpen] = useState(false);
  const { purchaseInfo } = book;
  const bestOfferLinkId = findBestOfferLinkId({ bestOffer, storeLinks });
  const today = todayIsoDay(useProfileTimeZone());
  const [openedStore] = useState(() =>
    toStoreSourceDefaults({ bestOffer, purchaseInfo, storeLinks }),
  );
  const opened: OrderDeliveryValues = {
    expectedDeliveryDate: "",
    isFree: false,
    orderDate: today,
    store: openedStore,
  };

  const {
    clearErrors,
    control,
    formState: { errors, submitCount },
    getFieldState,
    getValues,
    handleSubmit,
    resetField,
    setError,
    setValue,
  } = useForm<OrderDeliveryValues>({
    defaultValues: opened,
    mode: "onTouched",
    resolver: zodResolver(
      buildOrderDeliverySchema({
        messages: {
          expectedBeforeOrder: tErrors("expectedBeforeOrder"),
          orderDateFuture: tErrors("orderDateFuture"),
          orderDateRequired: tErrors("orderDateRequired"),
          price: tOwnershipErrors("price"),
          priceMax: tOwnershipErrors("priceMax", {
            max: formatNumber(DELIVERY_INPUT_LIMITS.priceMax, locale),
          }),
          priceRequired: tErrors("priceRequired"),
          storeNameHtml: tForm("errors.html"),
          storeNameMax: tErrors("storeNameMax", { max: DELIVERY_INPUT_LIMITS.storeNameMax }),
          storeNameRequired: tErrors("storeNameRequired"),
        },
        storeLinks,
        today,
      }),
    ),
    shouldFocusError: false,
  });
  const [expectedDeliveryDate, isFree, orderDate, store] = useWatch({
    control,
    name: ["expectedDeliveryDate", "isFree", "orderDate", "store"],
  });

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: isOrderDeliveryDirty({
      opened,
      storeLinks,
      values: { expectedDeliveryDate, isFree, orderDate, store },
    }),
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  useEffect(() => {
    if (getFieldState("orderDate").isDirty || getValues("orderDate") === today) return;
    resetField("orderDate", { defaultValue: today });
  }, [getFieldState, getValues, resetField, today]);

  function chosenLink(): Nullable<BookStoreLinkView> {
    const { source } = getValues("store");
    return storeLinks.find((link) => link.id === source) ?? null;
  }

  function changeFree(next: boolean) {
    const value = getValues("store");
    if (next && hasTypedStorePrice({ link: chosenLink(), purchaseInfo, value })) {
      setFreePromptOpen(true);
      return;
    }
    applyFree(next);
  }

  function applyFree(next: boolean) {
    const price = next ? { price: "" } : toStoreSourcePrice({ link: chosenLink(), purchaseInfo });
    setValue("isFree", next);
    setValue("store", { ...getValues("store"), ...price });
    clearErrors(["store.currency", "store.price"]);
  }

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, DELIVERY_ERROR_CODES.expectedBeforeOrderDate)) {
      setError("expectedDeliveryDate", { message: deliveryErrorText(error), type: "server" });
      return null;
    }
    const { isFullyHandled } = applyMappedFieldErrors<OrderDeliveryValues>({
      error,
      form: { setError },
      targetOf: ({ field }) => {
        const message = tForm("errors.invalidValue");
        switch (field) {
          case "currency":
            return { message, path: "store.currency" };
          case "expectedDeliveryDate":
          case "orderDate":
            return { message, path: field };
          case "price":
            return { message, path: "store.price" };
          case "storeName":
            return chosenLink() === null ? { message, path: "store.storeName" } : null;
          default:
            return null;
        }
      },
    });
    return isFullyHandled ? null : deliveryErrorText(error);
  }

  function save(values: OrderDeliveryValues) {
    if (outcome.isUnresolved) return;
    const payload = buildOrderDeliveryPayload({ storeLinks, values });
    setFormError(null);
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
          setHasUnsavedLaterInput(true);
          return;
        }
        onDone();
      },
      readInput: () => getValues(),
      refreshVerified: () => syncBook(book),
      verify: async () => {
        const { delivery } = await readFreshBook(book.id);
        return isDeliverySaved({ delivery: delivery.active, payload });
      },
      write: () => createDelivery.mutateAsync({ id: book.id, payload }),
    });
  }

  return (
    <FormDialogForm
      isBusy={outcome.isBusy}
      onSubmit={(event) => void handleSubmit(save)(event)}
      ref={formRef}
    >
      <FormDialogBody>
        {renderFields(
          <div className="flex flex-col gap-4">
            <Controller
              control={control}
              name="store"
              render={({ field }) => (
                <StoreSourceFields
                  bestOfferLinkId={bestOfferLinkId}
                  errors={{
                    currency: errors.store?.currency,
                    price: errors.store?.price,
                    storeName: errors.store?.storeName,
                  }}
                  isPriceDisabled={isFree}
                  onBlur={field.onBlur}
                  onChange={(next) => field.onChange(isFree ? { ...next, price: "" } : next)}
                  purchaseInfo={purchaseInfo}
                  storeLinks={storeLinks}
                  value={field.value}
                />
              )}
            />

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
                <span className="font-medium text-ink">{tDelivery("form.free")}</span>
                <span className="text-xs text-muted-foreground">{tDelivery("form.freeHint")}</span>
              </span>
            </Label>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <FormFieldLabel htmlFor="order-delivery-order-date" requirement="required">
                  {t("orderDate")}
                </FormFieldLabel>
                <Controller
                  control={control}
                  name="orderDate"
                  render={({ field }) => (
                    <DateField
                      ariaLabel={t("orderDate")}
                      className="h-10 max-sm:h-11"
                      describedBy={errors.orderDate ? "order-delivery-order-date-error" : undefined}
                      id="order-delivery-order-date"
                      invalid={errors.orderDate !== undefined}
                      onChange={(next) => field.onChange(next ?? "")}
                      required
                      today={today}
                      value={field.value}
                    />
                  )}
                />
                <FieldError error={errors.orderDate} id="order-delivery-order-date-error" />
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <FormFieldLabel htmlFor="order-delivery-expected-date" requirement="optional">
                  {t("expectedDate")}
                </FormFieldLabel>
                <Controller
                  control={control}
                  name="expectedDeliveryDate"
                  render={({ field }) => (
                    <DateField
                      allowFuture
                      ariaLabel={t("expectedDate")}
                      className="h-10 max-sm:h-11"
                      describedBy={
                        errors.expectedDeliveryDate
                          ? "order-delivery-expected-date-error"
                          : undefined
                      }
                      id="order-delivery-expected-date"
                      invalid={errors.expectedDeliveryDate !== undefined}
                      onChange={(next) => field.onChange(next ?? "")}
                      today={today}
                      value={field.value}
                    />
                  )}
                />
                <FieldError
                  error={errors.expectedDeliveryDate}
                  id="order-delivery-expected-date-error"
                />
              </div>
            </div>
          </div>,
        )}

        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasUnsavedLaterInput ? (
          <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
        ) : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={outcome.isBusy}
        isSubmitDisabled={hasUnsavedLaterInput || outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={tConfirm("submit")}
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
