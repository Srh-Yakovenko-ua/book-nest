"use client";

import type { BestOfferView, BookStoreLinkView, BookView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { PURCHASE_INPUT_LIMITS, STORE_LINK_ERROR_CODES } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { DateField } from "@/components/date-field";
import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { FieldError } from "@/components/ui/field-error";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { findBestOfferLinkId } from "@/features/books-to-buy";
import { useProfileTimeZone } from "@/features/settings";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors, isApiErrorCode } from "@/lib/api-errors";
import { formatNumber } from "@/lib/format";
import { todayIsoDay } from "@/lib/iso-day";

import type { MarkBoughtValues } from "../model/mark-bought-form";

import { useReadFreshBook } from "../api/use-book";
import { useBookMutationSync } from "../api/use-book-mutation-sync";
import { useMarkBought } from "../api/use-ownership";
import {
  buildMarkBoughtPayload,
  buildMarkBoughtSchema,
  isMarkBoughtDraftDirty,
  isMarkBoughtSaved,
  isStoreLinkChosen,
} from "../model/mark-bought-form";
import { toStoreSourceDefaults } from "../model/store-source";
import { StoreSourceFields } from "./store-source-fields";

type MarkBoughtFormProps = Partial<Pick<FormDialogControls, "onCancel" | "onDraftChange">> &
  Pick<FormDialogControls, "onDone"> & {
    bestOffer: Nullable<BestOfferView>;
    book: BookView;
    onSuccess?: (updated?: BookView) => void;
    renderFields?: (fields: ReactNode) => ReactNode;
    storeLinks: BookStoreLinkView[];
  };

export function MarkBoughtForm({
  bestOffer,
  book: currentBook,
  onCancel,
  onDone,
  onDraftChange,
  onSuccess,
  renderFields = (fields) => fields,
  storeLinks: currentStoreLinks,
}: MarkBoughtFormProps) {
  const locale = useLocale();
  const t = useTranslations("books.details.ownership.buyConfirm");
  const tOwnership = useTranslations("books.details.ownership");
  const tErrors = useTranslations("books.details.ownership.errors");
  const tForm = useTranslations("common.form");
  const markBought = useMarkBought();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);
  const [book] = useState(currentBook);
  const [openedStoreLinks] = useState(currentStoreLinks);
  const storeLinks = openedStoreLinks.length === 0 ? currentStoreLinks : openedStoreLinks;
  const bestOfferLinkId = findBestOfferLinkId({ bestOffer, storeLinks });
  const today = todayIsoDay(useProfileTimeZone());
  const [openedStore] = useState(() =>
    toStoreSourceDefaults({ bestOffer, purchaseInfo: book.purchaseInfo, storeLinks }),
  );

  const {
    control,
    formState: { errors, submitCount },
    getFieldState,
    getValues,
    handleSubmit,
    resetField,
    setError,
  } = useForm<MarkBoughtValues>({
    defaultValues: { purchasedAt: today, store: openedStore },
    mode: "onTouched",
    resolver: zodResolver(
      buildMarkBoughtSchema({
        messages: {
          price: tErrors("price"),
          priceMax: tErrors("priceMax", {
            max: formatNumber(PURCHASE_INPUT_LIMITS.priceMax, locale),
          }),
          purchaseDateFuture: tErrors("purchaseDateFuture"),
          purchaseDateRequired: tErrors("purchaseDateRequired"),
          storeNameHtml: tForm("errors.html"),
          storeNameMax: tErrors("storeNameMax", { max: PURCHASE_INPUT_LIMITS.storeNameMax }),
        },
        storeLinks,
        today,
      }),
    ),
    shouldFocusError: false,
  });
  const [purchasedAt, store] = useWatch({ control, name: ["purchasedAt", "store"] });

  useReportCloseGuardDraft(
    (draft) => {
      onDraftChange?.(draft);
    },
    {
      isDirty: isMarkBoughtDraftDirty({
        opened: { purchasedAt: today, store: openedStore },
        storeLinks,
        values: { purchasedAt, store },
      }),
      isPending: outcome.isBusy,
      isUnresolved: outcome.isUnresolved,
    },
  );
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  useEffect(() => {
    if (getFieldState("purchasedAt").isDirty || getValues("purchasedAt") === today) return;
    resetField("purchasedAt", { defaultValue: today });
  }, [getFieldState, getValues, resetField, today]);

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, STORE_LINK_ERROR_CODES.NOT_IN_WISHLIST)) {
      return tErrors("notInWishlist");
    }
    const { isFullyHandled } = applyMappedFieldErrors<MarkBoughtValues>({
      error,
      form: { setError },
      targetOf: ({ field }) => {
        const message = tForm("errors.invalidValue");
        switch (field) {
          case "currency":
            return { message: tForm("required.currency"), path: "store.currency" };
          case "expectedPrice":
            return { message, path: "store.price" };
          case "purchasedAt":
            return { message, path: "purchasedAt" };
          case "storeName":
            return isStoreLinkChosen({ store: getValues("store"), storeLinks })
              ? null
              : { message, path: "store.storeName" };
          default:
            return null;
        }
      },
    });
    return isFullyHandled ? null : tErrors("generic");
  }

  function save(values: MarkBoughtValues) {
    if (outcome.isUnresolved) return;
    const payload = buildMarkBoughtPayload({
      openedStore,
      purchaseInfo: book.purchaseInfo,
      storeLinks,
      values,
    });
    setFormError(null);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error));
        else toast.error(tOwnership("toast.error"));
      },
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        if (!isMounted) {
          toast.success(tOwnership("toast.updated"));
          return;
        }
        if (hasLaterInput) {
          setHasUnsavedLaterInput(true);
          return;
        }
        onSuccess?.(result);
        onDone();
      },
      readInput: () => getValues(),
      refreshVerified: () => syncBook(book),
      verify: async () => isMarkBoughtSaved({ book: await readFreshBook(book.id), payload }),
      write: () => markBought.mutateAsync({ id: book.id, payload }),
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
                  onBlur={field.onBlur}
                  onChange={field.onChange}
                  purchaseInfo={book.purchaseInfo}
                  storeLinks={storeLinks}
                  value={field.value}
                />
              )}
            />

            <div className="flex flex-col gap-2">
              <FormFieldLabel htmlFor="mark-bought-date" requirement="required">
                {t("date")}
              </FormFieldLabel>
              <Controller
                control={control}
                name="purchasedAt"
                render={({ field }) => (
                  <DateField
                    ariaLabel={t("date")}
                    className="h-10 max-sm:h-11"
                    describedBy={errors.purchasedAt ? "mark-bought-date-error" : undefined}
                    id="mark-bought-date"
                    invalid={errors.purchasedAt !== undefined}
                    onChange={(next) => field.onChange(next ?? "")}
                    required
                    today={today}
                    value={field.value}
                  />
                )}
              />
              <FieldError error={errors.purchasedAt} id="mark-bought-date-error" />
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
        onCancel={onCancel ?? onDone}
        submitLabel={t("submit")}
      />
    </FormDialogForm>
  );
}
