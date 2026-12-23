"use client";

import type { Nullable } from "@app/shared";
import type { FormEvent, ReactNode } from "react";

import { QUOTE_INPUT_LIMITS } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { Controller, useWatch } from "react-hook-form";

import type { BookSelectOption } from "@/features/books/model/book-select-option";
import type { FormDialogControls } from "@/hooks/use-form-dialog";

import { FormAdditionalOptions } from "@/components/form-additional-options";
import { FormBookChangeDialog } from "@/components/form-book-change-dialog";
import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { SuggestionCombobox } from "@/components/suggestion-combobox";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useBookChapters } from "@/features/books/api/use-book-chapters";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";

import type { QuoteFormValues } from "../model/quote-form";
import type { useQuoteForm } from "../model/use-quote-form";

import { hasQuoteDetails } from "../model/quote-form";
import { QUOTE_BOOK_FIELD_SELECTOR, QuoteBookField } from "./quote-book-field";

type QuoteFormProps = Pick<FormDialogControls, "onCancel" | "onDraftChange"> & {
  baseline: QuoteFormValues;
  children: ReactNode;
  fixedBook: Nullable<BookSelectOption>;
  hint?: string;
  isSubmitDisabled: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  outcome: { isBusy: boolean; isUnresolved: boolean };
  quoteForm: ReturnType<typeof useQuoteForm>;
  submitLabel: string;
};

export function QuoteForm({
  baseline,
  children,
  fixedBook,
  hint,
  isSubmitDisabled,
  onCancel,
  onDraftChange,
  onSubmit,
  outcome,
  quoteForm,
  submitLabel,
}: QuoteFormProps) {
  const t = useTranslations("quotes.dialog");
  const formRef = useRef<HTMLFormElement>(null);
  const { bookChangeGuard, form, isChanged, pageMax, requestBookChange, selectedBookId } =
    quoteForm;
  const {
    control,
    formState: { errors, submitCount },
    register,
  } = form;
  const text = useWatch({ control, name: "text" });
  const comment = useWatch({ control, name: "comment" });
  const chaptersQuery = useBookChapters(selectedBookId, { enabled: true });

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: isChanged,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: outcome.isBusy });

  return (
    <>
      <FormDialogForm isBusy={outcome.isBusy} onSubmit={onSubmit} ref={formRef}>
        <FormDialogBody>
          <QuoteBookField
            control={control}
            error={errors.book}
            fixedBook={fixedBook}
            onBookRequest={requestBookChange}
          />

          <div className="flex flex-col gap-2">
            <FormFieldLabel htmlFor="quote-text" requirement="required">
              {t("text")}
            </FormFieldLabel>
            <div className="relative">
              <Textarea
                aria-describedby={errors.text ? "quote-text-error" : undefined}
                aria-invalid={errors.text !== undefined}
                aria-required
                className="min-h-32 pb-7"
                id="quote-text"
                placeholder={t("textPlaceholder")}
                {...register("text")}
              />
              <span className="pointer-events-none absolute right-3 bottom-2 text-xs text-muted-foreground tabular-nums">
                {`${text.length} / ${QUOTE_INPUT_LIMITS.textMax}`}
              </span>
            </div>
            <FieldError error={errors.text} id="quote-text-error" />
          </div>

          <div className="flex flex-col gap-2 sm:w-44">
            <FormFieldLabel htmlFor="quote-page" requirement="optional">
              {t("page")}
            </FormFieldLabel>
            <Input
              aria-describedby={errors.page ? "quote-page-error" : undefined}
              aria-invalid={errors.page !== undefined}
              className="h-10"
              id="quote-page"
              inputMode="numeric"
              max={pageMax}
              min={QUOTE_INPUT_LIMITS.pageMin}
              onKeyDown={blockNegativeNumberKeys}
              onPaste={blockNegativeNumberPaste}
              placeholder={t("pagePlaceholder")}
              step="1"
              type="number"
              {...register("page")}
            />
            <FieldError error={errors.page} id="quote-page-error" />
          </div>

          <Controller
            control={control}
            name="isSpoiler"
            render={({ field }) => (
              <div className="flex items-start gap-3">
                <Switch
                  aria-describedby="quote-is-spoiler-help"
                  checked={field.value}
                  className="mt-0.5"
                  id="quote-is-spoiler"
                  onCheckedChange={field.onChange}
                />
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor="quote-is-spoiler">{t("spoilerToggle")}</Label>
                  <p className="text-xs text-muted-foreground" id="quote-is-spoiler-help">
                    {t("spoilerToggleHelper")}
                  </p>
                </div>
              </div>
            )}
          />

          <FormAdditionalOptions
            isInitiallyOpen={hasQuoteDetails(baseline)}
            needsAttention={errors.chapter !== undefined || errors.comment !== undefined}
          >
            <div className="flex flex-col gap-2">
              <FormFieldLabel htmlFor="quote-chapter" requirement="optional">
                {t("chapter")}
              </FormFieldLabel>
              <Controller
                control={control}
                name="chapter"
                render={({ field }) => (
                  <SuggestionCombobox
                    describedBy={errors.chapter ? "quote-chapter-error" : undefined}
                    id="quote-chapter"
                    invalid={errors.chapter !== undefined}
                    maxLength={QUOTE_INPUT_LIMITS.chapterMax}
                    onChange={field.onChange}
                    options={chaptersQuery.data ?? []}
                    placeholder={t("chapterPlaceholder")}
                    value={field.value}
                  />
                )}
              />
              <FieldError error={errors.chapter} id="quote-chapter-error" />
            </div>

            <div className="flex flex-col gap-2">
              <FormFieldLabel htmlFor="quote-comment" requirement="optional">
                {t("comment")}
              </FormFieldLabel>
              <div className="relative">
                <Textarea
                  aria-describedby={errors.comment ? "quote-comment-error" : undefined}
                  aria-invalid={errors.comment !== undefined}
                  className="min-h-24 pb-7"
                  id="quote-comment"
                  placeholder={t("commentPlaceholder")}
                  {...register("comment")}
                />
                <span className="pointer-events-none absolute right-3 bottom-2 text-xs text-muted-foreground tabular-nums">
                  {`${comment.length} / ${QUOTE_INPUT_LIMITS.commentMax}`}
                </span>
              </div>
              <FieldError error={errors.comment} id="quote-comment-error" />
            </div>

            <Controller
              control={control}
              name="isFavorite"
              render={({ field }) => (
                <div className="flex items-start gap-3">
                  <Switch
                    aria-describedby="quote-is-favorite-help"
                    checked={field.value}
                    className="mt-0.5"
                    id="quote-is-favorite"
                    onCheckedChange={field.onChange}
                  />
                  <div className="flex flex-col gap-0.5">
                    <Label htmlFor="quote-is-favorite">{t("favoriteToggle")}</Label>
                    <p className="text-xs text-muted-foreground" id="quote-is-favorite-help">
                      {t("favoriteToggleHelper")}
                    </p>
                  </div>
                </div>
              )}
            />
          </FormAdditionalOptions>
          {children}
        </FormDialogBody>
        <FormDialogFooter
          hint={hint}
          isBusy={outcome.isBusy}
          isSubmitDisabled={isSubmitDisabled}
          onCancel={onCancel}
          submitLabel={submitLabel}
        />
      </FormDialogForm>
      <FormBookChangeDialog {...bookChangeGuard} bookFieldSelector={QUOTE_BOOK_FIELD_SELECTOR} />
    </>
  );
}
