"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormSetValue,
  useWatch,
} from "react-hook-form";

import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { NumberStepper } from "@/components/ui/number-stepper";
import { Segmented } from "@/components/ui/segmented";
import { Link } from "@/i18n/navigation";

import type {
  AuthorSelection,
  CreateBookFormValues,
  SeriesPartNumberConflict,
  SeriesSelection,
} from "../model/create-book-form";

import { firstErrorMessage } from "../model/book-form-error-fields";
import { BOOK_TYPE_FIELDS } from "../model/section-completeness";
import { CreateSeriesDialog } from "./create-series-dialog";
import { FormSection } from "./form-section";
import { SeriesAutocomplete } from "./series-autocomplete";
import { useSectionCompletion } from "./use-section-completion";

const PART_NUMBER_MAX = 999;

type BookTypeSectionProps = {
  authorSelections: AuthorSelection[];
  control: Control<CreateBookFormValues>;
  errors: FieldErrors<CreateBookFormValues>;
  onChildOpenChange?: (isOpen: boolean) => void;
  onRequestSoloChange?: (apply: () => void) => void;
  onSeriesSelectionChange: (selection: null | SeriesSelection) => void;
  seriesConflict: null | SeriesPartNumberConflict;
  seriesSelection: null | SeriesSelection;
  setValue: UseFormSetValue<CreateBookFormValues>;
};

export function BookTypeSection({
  authorSelections,
  control,
  errors,
  onChildOpenChange,
  onRequestSoloChange,
  onSeriesSelectionChange,
  seriesConflict,
  seriesSelection,
  setValue,
}: BookTypeSectionProps) {
  const t = useTranslations("books");
  const tCommon = useTranslations("common");
  const bookType = useWatch({ control, name: "bookType" }) ?? "solo";
  const partNumberValue = useWatch({ control, name: "partNumber" });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pendingName, setPendingName] = useState("");
  const complete = useSectionCompletion(control, BOOK_TYPE_FIELDS);

  const selectedTotalBooks = seriesTotalBooks(seriesSelection);

  function applySolo() {
    setValue("bookType", "solo");
    setValue("partNumber", undefined);
    onSeriesSelectionChange(null);
  }

  function changeDialogOpen(isOpen: boolean) {
    setDialogOpen(isOpen);
    onChildOpenChange?.(isOpen);
  }

  function handleBookTypeChange(next: string) {
    if (next === bookType) return;
    if (next === "series_part") {
      setValue("bookType", "series_part");
      setValue("partNumber", 1);
      return;
    }
    const hasPlacement =
      seriesSelection !== null || (typeof partNumberValue === "number" && partNumberValue !== 1);
    if (onRequestSoloChange && hasPlacement) {
      onRequestSoloChange(applySolo);
      return;
    }
    applySolo();
  }

  const seriesError = errors.seriesId?.message ?? firstErrorMessage(errors.newSeries);
  const takenPart =
    seriesConflict !== null && seriesConflict.partNumber === partNumberValue
      ? seriesConflict
      : null;
  const isPartNumberInvalid = takenPart !== null || errors.partNumber !== undefined;

  function renderPartNumberError() {
    if (takenPart !== null) {
      return (
        <p className="text-xs text-destructive" id="book-part-number-error" role="alert">
          {t.rich("bookType.errors.partNumberTaken", {
            link: (chunks) => (
              <Link
                className="font-medium underline underline-offset-2"
                href={`/books/${takenPart.bookId}/edit`}
                rel="noopener noreferrer"
                target="_blank"
              >
                {chunks}
              </Link>
            ),
            number: takenPart.partNumber,
            title: takenPart.bookTitle,
          })}
        </p>
      );
    }
    return <FieldError error={errors.partNumber} id="book-part-number-error" />;
  }

  return (
    <FormSection
      complete={complete}
      completeLabel={t("form.sectionComplete")}
      description={t("bookType.description")}
      icon="layers"
      title={t("bookType.title")}
    >
      <Controller
        control={control}
        name="bookType"
        render={({ field }) => (
          <Segmented
            block
            label={t("bookType.title")}
            onValueChange={handleBookTypeChange}
            options={[
              { label: t("bookType.options.solo"), value: "solo" },
              { label: t("bookType.options.series_part"), value: "series_part" },
            ]}
            value={field.value ?? "solo"}
          />
        )}
      />

      {bookType === "series_part" ? (
        <div className="flex flex-col gap-4 rounded-md border border-border bg-secondary/40 p-4 motion-safe:animate-in motion-safe:duration-300 motion-safe:slide-in-from-top-1">
          <div className="flex flex-col gap-2">
            <Label htmlFor="book-series">{t("bookType.series")}</Label>
            <SeriesAutocomplete
              authorSelections={authorSelections}
              describedBy={seriesError === undefined ? undefined : "book-series-error"}
              id="book-series"
              invalid={seriesError !== undefined}
              label={t("bookType.series")}
              onChange={onSeriesSelectionChange}
              onCreateRequest={(name) => {
                setPendingName(name);
                changeDialogOpen(true);
              }}
              placeholder={t("bookType.seriesPlaceholder")}
              value={seriesSelection}
            />
            {seriesSelection?.kind === "new" ? (
              <p className="flex items-center gap-1.5 text-xs text-primary">
                {t("bookType.seriesDraft", { name: seriesSelection.name })}
              </p>
            ) : null}
            {seriesError === undefined ? null : (
              <p className="text-xs text-destructive" id="book-series-error" role="alert">
                {seriesError}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="book-part-number">{t("bookType.partNumber")}</Label>
            <Controller
              control={control}
              name="partNumber"
              render={({ field }) => (
                <div aria-invalid={isPartNumberInvalid}>
                  <NumberStepper
                    ariaLabel={t("bookType.partNumber")}
                    decrementLabel={tCommon("decrement")}
                    describedBy={isPartNumberInvalid ? "book-part-number-error" : undefined}
                    id="book-part-number"
                    incrementLabel={tCommon("increment")}
                    max={PART_NUMBER_MAX}
                    min={1}
                    onValueChange={field.onChange}
                    size="sm"
                    value={typeof field.value === "number" ? field.value : 1}
                  />
                </div>
              )}
            />
            {selectedTotalBooks !== undefined ? (
              <p className="text-xs text-muted-foreground">
                {t("bookType.partNumberHint", { total: selectedTotalBooks })}
              </p>
            ) : null}
            {renderPartNumberError()}
          </div>
        </div>
      ) : null}

      <CreateSeriesDialog
        authorSelections={authorSelections}
        initialName={pendingName}
        onConfirm={onSeriesSelectionChange}
        onOpenChange={changeDialogOpen}
        open={dialogOpen}
      />
    </FormSection>
  );
}

function seriesTotalBooks(selection: null | SeriesSelection): number | undefined {
  if (selection === null) return undefined;
  if (selection.kind === "new") return selection.draft.totalBooks;
  return selection.totalBooks;
}
