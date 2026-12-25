"use client";

import type { BookStoreLinkView, BookView, Nullable } from "@app/shared";

import {
  MAX_STORE_LINKS_PER_BOOK,
  STORE_LINK_ERROR_CODES,
  WISHLIST_INPUT_LIMITS,
} from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { BookCoverFallback } from "@/components/book-cover-fallback";
import { FormBanner } from "@/components/form-banner";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { UiIcon } from "@/components/icons";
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
import { StoreAutocomplete } from "@/features/books/components/store-autocomplete";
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
import { formatNumber } from "@/lib/format";
import { CURRENCY_LABELS } from "@/lib/format-price";

import { useReadFreshStoreLinks } from "../api/use-book-store-links";
import { useAddStoreLink, useEditStoreLink, useStoreLinksSync } from "../api/use-store-links";
import {
  buildStoreLinkSchema,
  isStoreLinkSaved,
  STORE_LINK_CURRENCIES,
  storeLinkFormDefaults,
  storeLinkPatch,
  type StoreLinkValues,
  toStoreLinkPayload,
} from "../model/store-link-form";

export type StoreLinkBook = Pick<BookView, "authors" | "cover" | "id" | "publisher" | "title">;

type StoreLinkFormProps = FormDialogControls & {
  book: StoreLinkBook;
  link: Nullable<BookStoreLinkView>;
};

export function StoreLinkForm({
  book,
  link: currentLink,
  onCancel,
  onDone,
  onDraftChange,
}: StoreLinkFormProps) {
  const t = useTranslations("booksToBuy.storeLinkDialog");
  const tErrors = useTranslations("booksToBuy.storeLinkDialog.errors");
  const tForm = useTranslations("common.form");
  const locale = useLocale();
  const addLink = useAddStoreLink();
  const editLink = useEditStoreLink();
  const readFreshStoreLinks = useReadFreshStoreLinks();
  const syncStoreLinks = useStoreLinksSync();
  const outcome = useSubmissionOutcome();
  const formRef = useRef<HTMLFormElement>(null);
  const [link] = useState(currentLink);
  const [baseline, setBaseline] = useState(() => storeLinkFormDefaults(link));
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);

  const {
    control,
    formState: { errors, submitCount },
    getValues,
    handleSubmit,
    register,
    setError,
  } = useForm<StoreLinkValues>({
    defaultValues: baseline,
    mode: "onTouched",
    resolver: zodResolver(
      buildStoreLinkSchema({
        price: tErrors("price"),
        priceMax: tErrors("priceMax", {
          max: formatNumber(WISHLIST_INPUT_LIMITS.priceMax, locale),
        }),
        storeNameHtml: tForm("errors.html"),
        storeNameMax: tErrors("storeNameMax", { max: WISHLIST_INPUT_LIMITS.storeNameMax }),
        storeNameRequired: tErrors("storeNameRequired"),
        url: tErrors("url"),
        urlMax: tErrors("urlMax", { max: WISHLIST_INPUT_LIMITS.storeUrlMax }),
        urlRequired: tErrors("urlRequired"),
      }),
    ),
    shouldFocusError: false,
  });
  const current = { ...baseline, ...useWatch({ control }) };
  const isEdit = link !== null;
  const isDirty = storeLinkPatch({ baseline, current }) !== null;
  const isUnchangedEdit = isEdit && !isDirty;
  const isSubmitDisabled =
    isUnchangedEdit || (!isEdit && hasUnsavedLaterInput) || outcome.isUnresolved;

  useReportCloseGuardDraft(onDraftChange, {
    isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  function explainRejection(error: unknown): Nullable<string> {
    if (isApiErrorCode(error, STORE_LINK_ERROR_CODES.DUPLICATE_URL)) {
      setError("url", { message: tErrors("duplicateUrl"), type: "server" });
      return null;
    }
    if (isApiErrorCode(error, STORE_LINK_ERROR_CODES.MAX_LINKS_REACHED)) {
      return tErrors("maxLinks", { max: MAX_STORE_LINKS_PER_BOOK });
    }
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return tForm("errors.gone");
    const { isFullyHandled } = applyMappedFieldErrors<StoreLinkValues>({
      error,
      form: { setError },
      targetOf: ({ field }) => {
        switch (field) {
          case "currency":
          case "price":
          case "storeName":
          case "url":
            return { message: tForm("errors.invalidValue"), path: field };
          default:
            return null;
        }
      },
    });
    return isFullyHandled ? null : tErrors("generic");
  }

  function toRequest(values: StoreLinkValues) {
    if (link === null) {
      const payload = toStoreLinkPayload(values);
      return {
        isSaved: (links: BookStoreLinkView[]) =>
          isStoreLinkSaved({ link: links.find(({ url }) => url === payload.url), payload }),
        write: () => addLink.mutateAsync({ bookId: book.id, payload }),
      };
    }
    const payload = storeLinkPatch({ baseline, current: values });
    if (payload === null) return null;
    return {
      isSaved: (links: BookStoreLinkView[]) =>
        isStoreLinkSaved({ link: links.find(({ id }) => id === link.id), payload }),
      write: () => editLink.mutateAsync({ bookId: book.id, linkId: link.id, payload }),
    };
  }

  function save(values: StoreLinkValues) {
    const request = toRequest(values);
    if (request === null) return;
    setFormError(null);
    setHasUnsavedLaterInput(false);
    void outcome.submit<BookStoreLinkView>({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explainRejection(error));
        else toast.error(tErrors("generic"));
      },
      onSaved: ({ hasLaterInput, isMounted }) => {
        if (isMounted && hasLaterInput) {
          if (isEdit) setBaseline(values);
          setHasUnsavedLaterInput(true);
          return;
        }
        toast.success(isEdit ? t("editSuccess") : t("addSuccess"));
        if (isMounted) onDone();
      },
      readInput: () => getValues(),
      refreshVerified: () => syncStoreLinks(book.id),
      verify: async () => request.isSaved((await readFreshStoreLinks(book.id)).storeLinks),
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
        <StoreLinkBookPreview book={book} />

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="store-link-store-name" requirement="required">
            {t("storeName")}
          </FormFieldLabel>
          <Controller
            control={control}
            name="storeName"
            render={({ field }) => (
              <StoreAutocomplete
                describedBy={errors.storeName ? "store-link-store-name-error" : undefined}
                id="store-link-store-name"
                invalid={errors.storeName !== undefined}
                label={t("storeName")}
                onChange={field.onChange}
                placeholder={t("storeNamePlaceholder")}
                required
                value={field.value}
              />
            )}
          />
          <FieldError error={errors.storeName} id="store-link-store-name-error" />
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="store-link-url" requirement="required">
            {t("url")}
          </FormFieldLabel>
          <Input
            aria-describedby={errors.url ? "store-link-url-error" : undefined}
            aria-invalid={errors.url !== undefined}
            aria-required
            autoComplete="off"
            className="h-10"
            id="store-link-url"
            inputMode="url"
            placeholder={t("urlPlaceholder")}
            {...register("url")}
          />
          <FieldError error={errors.url} id="store-link-url-error" />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <FormFieldLabel htmlFor="store-link-price" requirement="optional">
              {t("price")}
            </FormFieldLabel>
            <Input
              aria-describedby={errors.price ? "store-link-price-error" : undefined}
              aria-invalid={errors.price !== undefined}
              className="h-10"
              id="store-link-price"
              inputMode="decimal"
              min={WISHLIST_INPUT_LIMITS.priceMin}
              onKeyDown={blockNegativeNumberKeys}
              onPaste={blockNegativeNumberPaste}
              placeholder="0"
              step="0.01"
              type="number"
              {...register("price")}
            />
            <FieldError error={errors.price} id="store-link-price-error" />
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-32">
            <Label htmlFor="store-link-currency">{t("currency")}</Label>
            <Controller
              control={control}
              name="currency"
              render={({ field }) => (
                <Select onValueChange={field.onChange} value={field.value}>
                  <SelectTrigger
                    aria-describedby={errors.currency ? "store-link-currency-error" : undefined}
                    aria-invalid={errors.currency !== undefined}
                    className="h-10 w-full data-[size=default]:h-10"
                    id="store-link-currency"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STORE_LINK_CURRENCIES.map((currency) => (
                      <SelectItem key={currency} value={currency}>
                        {CURRENCY_LABELS[currency]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError error={errors.currency} id="store-link-currency-error" />
          </div>
        </div>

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
        submitLabel={isEdit ? tForm("save") : t("addSubmit")}
      />
    </FormDialogForm>
  );
}

function StoreLinkBookPreview({ book }: { book: StoreLinkBook }) {
  const authorNames = book.authors.map((author) => author.name).join(", ");
  const coverSrc = book.cover?.urls.thumb;

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-3">
      {coverSrc === undefined ? (
        <BookCoverFallback
          alt={book.title}
          className="aspect-3/4 w-11 rounded-md"
          seed={book.id}
          sizes="44px"
        />
      ) : (
        <div className="relative aspect-3/4 w-11 shrink-0 overflow-hidden rounded-md bg-accent">
          <Image
            alt={book.title}
            className="object-cover"
            fill
            sizes="44px"
            src={coverSrc}
            unoptimized
          />
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="line-clamp-2 font-heading text-sm leading-tight font-semibold wrap-anywhere text-ink sm:text-lg">
          {book.title}
        </p>
        {authorNames.length > 0 ? (
          <p className="truncate text-xs text-muted-foreground">{authorNames}</p>
        ) : null}
        {book.publisher === null ? null : (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <UiIcon className="shrink-0" name="building" size={12} />
            <span className="min-w-0 truncate">{book.publisher.name}</span>
          </p>
        )}
      </div>
    </div>
  );
}
