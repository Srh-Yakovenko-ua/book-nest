"use client";

import type { BookView, Nullable } from "@app/shared";

import {
  MAX_STORE_LINKS_PER_BOOK,
  STORE_LINK_ERROR_CODES,
  WISHLIST_INPUT_LIMITS,
} from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { applyMappedFieldErrors, isApiErrorCode } from "@/lib/api-errors";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";
import { formatNumber } from "@/lib/format";

import { useReadFreshBook } from "../api/use-book";
import { useBookMutationSync } from "../api/use-book-mutation-sync";
import { useWantToBuy } from "../api/use-ownership";
import { STORE_SOURCE_CURRENCIES } from "../model/store-source";
import {
  buildWantToBuyPayload,
  buildWantToBuySchema,
  EMPTY_WANT_TO_BUY_FORM,
  isWantToBuyDirty,
  type WantToBuyValues,
} from "../model/want-to-buy-form";

type WantToBuyBook = Pick<BookView, "id">;

type WantToBuyDialogProps = {
  book: WantToBuyBook;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  open: boolean;
};

export function WantToBuyDialog({ book, onOpenChange, onSuccess, open }: WantToBuyDialogProps) {
  const t = useTranslations("books.details.ownership.buyDialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("wishlistDescription")}
      size="standard"
      title={t("title")}
    >
      <WantToBuyForm {...dialog.form} book={book} onSuccess={onSuccess} />
    </FormDialogFrame>
  );
}

function WantToBuyForm({
  book,
  onCancel,
  onDone,
  onDraftChange,
  onSuccess,
}: FormDialogControls & { book: WantToBuyBook; onSuccess?: () => void }) {
  const locale = useLocale();
  const t = useTranslations("books.details.ownership.buyDialog");
  const tOwnership = useTranslations("books.details.ownership");
  const tErrors = useTranslations("books.details.ownership.errors");
  const tForm = useTranslations("common.form");
  const wantToBuy = useWantToBuy();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);

  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
    setError,
  } = useForm<WantToBuyValues>({
    defaultValues: EMPTY_WANT_TO_BUY_FORM,
    mode: "onTouched",
    resolver: zodResolver(
      buildWantToBuySchema({
        currencyRequired: tForm("required.currency"),
        html: tForm("errors.html"),
        price: tErrors("price"),
        priceMax: tErrors("priceMax", {
          max: formatNumber(WISHLIST_INPUT_LIMITS.priceMax, locale),
        }),
        storeNameMax: tErrors("storeNameMax", { max: WISHLIST_INPUT_LIMITS.storeNameMax }),
        storeNameRequired: tErrors("storeNameRequired"),
        storeRequiredForPrice: tErrors("storeRequiredForPrice"),
        storeUrl: tErrors("storeUrl"),
        storeUrlMax: tErrors("storeUrlMax", { max: WISHLIST_INPUT_LIMITS.storeUrlMax }),
        storeUrlRequired: tErrors("storeUrlRequired"),
      }),
    ),
    shouldFocusError: false,
  });
  const [expectedPrice, storeName, storeUrl] = useWatch({
    control,
    name: ["expectedPrice", "storeName", "storeUrl"],
  });

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: isWantToBuyDirty({ expectedPrice, storeName, storeUrl }),
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, STORE_LINK_ERROR_CODES.MAX_LINKS_REACHED)) {
      return tErrors("maxLinks", { max: MAX_STORE_LINKS_PER_BOOK });
    }
    const { isFullyHandled } = applyMappedFieldErrors<WantToBuyValues>({
      error,
      form: { setError },
      targetOf: ({ field }) => {
        const message = tForm("errors.invalidValue");
        switch (field) {
          case "storeLink.currency":
            return { message, path: "currency" };
          case "storeLink.price":
            return { message, path: "expectedPrice" };
          case "storeLink.storeName":
            return { message, path: "storeName" };
          case "storeLink.url":
            return { message, path: "storeUrl" };
          default:
            return null;
        }
      },
    });
    return isFullyHandled ? null : tErrors("generic");
  }

  function save(values: WantToBuyValues) {
    if (outcome.isUnresolved) return;
    const payload = buildWantToBuyPayload(values);
    setFormError(null);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error));
        else toast.error(tOwnership("toast.error"));
      },
      onSaved: ({ hasLaterInput, isMounted }) => {
        if (!isMounted) {
          toast.success(tOwnership("toast.updated"));
          return;
        }
        if (hasLaterInput) {
          setHasUnsavedLaterInput(true);
          return;
        }
        onSuccess?.();
        onDone();
      },
      readInput: () => getValues(),
      refreshVerified: () => syncBook(book),
      verify: async () => (await readFreshBook(book.id)).ownershipStatus === "want_to_buy",
      write: () => wantToBuy.mutateAsync({ id: book.id, payload }),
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
          <FormFieldLabel htmlFor="buy-store-name" requirement="optional">
            {t("storeName")}
          </FormFieldLabel>
          <Input
            aria-describedby={errors.storeName ? "buy-store-name-error" : undefined}
            aria-invalid={errors.storeName !== undefined}
            autoComplete="off"
            className="h-10"
            id="buy-store-name"
            placeholder={t("storeNamePlaceholder")}
            {...register("storeName")}
          />
          <FieldError error={errors.storeName} id="buy-store-name-error" />
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="buy-store-url" requirement="optional">
            {t("storeUrl")}
          </FormFieldLabel>
          <Input
            aria-describedby={errors.storeUrl ? "buy-store-url-error" : undefined}
            aria-invalid={errors.storeUrl !== undefined}
            autoComplete="off"
            className="h-10"
            id="buy-store-url"
            inputMode="url"
            placeholder={t("storeUrlPlaceholder")}
            {...register("storeUrl")}
          />
          <FieldError error={errors.storeUrl} id="buy-store-url-error" />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex flex-1 flex-col gap-2">
            <FormFieldLabel htmlFor="buy-expected-price" requirement="optional">
              {t("expectedPrice")}
            </FormFieldLabel>
            <Input
              aria-describedby={errors.expectedPrice ? "buy-expected-price-error" : undefined}
              aria-invalid={errors.expectedPrice !== undefined}
              className="h-10"
              id="buy-expected-price"
              inputMode="decimal"
              min={WISHLIST_INPUT_LIMITS.priceMin}
              onKeyDown={blockNegativeNumberKeys}
              onPaste={blockNegativeNumberPaste}
              placeholder="0"
              step="0.01"
              type="number"
              {...register("expectedPrice")}
            />
            <FieldError error={errors.expectedPrice} id="buy-expected-price-error" />
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-32">
            <Label htmlFor="buy-currency">{t("currency")}</Label>
            <Controller
              control={control}
              name="currency"
              render={({ field }) => (
                <Select onValueChange={field.onChange} value={field.value}>
                  <SelectTrigger
                    aria-describedby={errors.currency ? "buy-currency-error" : undefined}
                    aria-invalid={errors.currency !== undefined}
                    className="h-10 w-full data-[size=default]:h-10"
                    id="buy-currency"
                    isClearable={field.value !== ""}
                    onClear={() => field.onChange("")}
                  >
                    <SelectValue placeholder={t("currencyPlaceholder")} />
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
            <FieldError error={errors.currency} id="buy-currency-error" />
          </div>
        </div>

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
        submitLabel={t("submit")}
      />
    </FormDialogForm>
  );
}
