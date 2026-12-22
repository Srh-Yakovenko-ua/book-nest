"use client";

import type { SeriesView, UpdateSeriesInput } from "@app/shared";

import { NewSeriesInputSchema, SERIES_DESCRIPTION_MAX } from "@app/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type AuthorSelection,
  authorSelectionToReference,
  AuthorsField,
  BOOK_GENRES_MAX,
  GenresField,
  SeriesStatusChips,
  useAuthorsFieldFocus,
} from "@/features/books";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import {
  blockNegativeNumberKeys,
  blockNegativeNumberPaste,
} from "@/lib/block-negative-number-keys";
import { focusFirstDialogField } from "@/lib/dialog-initial-focus";
import { linkSavedToast } from "@/lib/recovery-feedback";

import { useUpdateSeries } from "../api/use-update-series";

const NAME_MAX = 120;
const TOTAL_BOOKS_MIN = 1;
const TOTAL_BOOKS_MAX = 999;
type EditSeriesDialogProps = {
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  series: SeriesView;
};

type EditSeriesFormInput = z.input<typeof NewSeriesInputSchema>;
type EditSeriesFormOutput = z.output<typeof NewSeriesInputSchema>;

export function EditSeriesDialog({
  onCloseAutoFocus,
  onOpenChange,
  open,
  series,
}: EditSeriesDialogProps) {
  const t = useTranslations("series.editDialog");
  const tFields = useTranslations("series.dialog");

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={focusFirstDialogField}
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        {open ? (
          <EditSeriesForm onDone={() => onOpenChange(false)} series={series} tFields={tFields} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EditSeriesForm({
  onDone,
  series,
  tFields,
}: {
  onDone: () => void;
  series: SeriesView;
  tFields: ReturnType<typeof useTranslations<"series.dialog">>;
}) {
  const t = useTranslations("series.editDialog");
  const tToast = useTranslations("series.toast");
  const updateSeries = useUpdateSeries(series.id);
  const hasBooks = series.booksInSeries > 0;
  const [authors, setAuthors] = useState<AuthorSelection[]>(
    series.authors.map((author) => ({ id: author.id, kind: "catalog", name: author.name })),
  );
  const authorsFocus = useAuthorsFieldFocus();
  const [serverError, setServerError] = useState<null | string>(null);

  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    setError,
  } = useForm<EditSeriesFormInput, unknown, EditSeriesFormOutput>({
    defaultValues: {
      description: series.description ?? "",
      genres: series.genres,
      name: series.name,
      status: series.status,
      totalBooks: series.totalBooks ?? undefined,
    },
    mode: "onTouched",
    resolver: zodResolver(NewSeriesInputSchema),
  });

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    const description = values.description?.trim() ?? "";
    const payload: UpdateSeriesInput = {
      description: description.length > 0 ? description : null,
      genres: values.genres,
      name: values.name,
      status: values.status,
      totalBooks: values.totalBooks ?? null,
      ...(hasBooks ? {} : { authors: authors.map(authorSelectionToReference) }),
    };
    updateSeries.mutate(payload, {
      onError: (error) => {
        if (isApiErrorStatus(error, HTTP_STATUS.conflict)) {
          setError("name", { message: t("duplicate") });
          return;
        }
        if (isApiErrorStatus(error, HTTP_STATUS.unprocessableEntity)) {
          setError("totalBooks", { message: t("totalBooksTooLow") });
          return;
        }
        setServerError(t("genericError"));
      },
      onSuccess: (updated) => {
        linkSavedToast({ toastId: toast.success(tToast("updated")), write: updated });
        onDone();
      },
    });
  });

  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={onSubmit}>
      <div className="flex flex-col gap-2">
        <Label htmlFor="edit-series-name">{tFields("name")}</Label>
        <Input
          aria-describedby={errors.name ? "edit-series-name-error" : undefined}
          aria-invalid={errors.name !== undefined}
          autoComplete="off"
          className="h-10"
          id="edit-series-name"
          maxLength={NAME_MAX}
          placeholder={tFields("namePlaceholder")}
          {...register("name")}
        />
        <FieldError error={errors.name} id="edit-series-name-error" />
      </div>

      <div className="flex flex-col gap-2">
        <Label {...(hasBooks ? {} : authorsFocus.labelProps)}>
          {tFields("authors")}
          {hasBooks ? null : (
            <>
              {" "}
              <span className="text-xs font-normal text-muted-foreground">
                {tFields("optional")}
              </span>
            </>
          )}
        </Label>
        {hasBooks ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs text-muted-foreground">{t("authorsDerivedHint")}</p>
            {series.authors.length > 0 ? (
              <p className="text-sm text-foreground">
                {series.authors.map((author) => author.name).join(", ")}
              </p>
            ) : null}
          </div>
        ) : (
          <AuthorsField
            invalid={false}
            onChange={setAuthors}
            value={authors}
            {...authorsFocus.fieldProps}
          />
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label>{tFields("status")}</Label>
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <SeriesStatusChips
              label={tFields("status")}
              onChange={field.onChange}
              value={field.value ?? "unknown"}
            />
          )}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="edit-series-genres">{tFields("genres")}</Label>
        <Controller
          control={control}
          name="genres"
          render={({ field }) => (
            <GenresField
              id="edit-series-genres"
              onChange={field.onChange}
              value={field.value ?? []}
            />
          )}
        />
        <p className="text-xs text-muted-foreground">
          {tFields("genresHint", { max: BOOK_GENRES_MAX })}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="edit-series-total-books">
          {tFields("totalBooks")}{" "}
          <span className="text-xs font-normal text-muted-foreground">{tFields("optional")}</span>
        </Label>
        <Input
          aria-describedby={errors.totalBooks ? "edit-series-total-books-error" : undefined}
          aria-invalid={errors.totalBooks !== undefined}
          autoComplete="off"
          className="h-10 sm:w-40"
          id="edit-series-total-books"
          inputMode="numeric"
          max={TOTAL_BOOKS_MAX}
          min={TOTAL_BOOKS_MIN}
          onKeyDown={blockNegativeNumberKeys}
          onPaste={blockNegativeNumberPaste}
          placeholder={tFields("totalBooksPlaceholder")}
          step={1}
          type="number"
          {...register("totalBooks", {
            setValueAs: (value: number | string) => (value === "" ? undefined : Number(value)),
          })}
        />
        <FieldError error={errors.totalBooks} id="edit-series-total-books-error" />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="edit-series-description">
          {tFields("descriptionLabel")}{" "}
          <span className="text-xs font-normal text-muted-foreground">{tFields("optional")}</span>
        </Label>
        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <>
              <Textarea
                aria-describedby="edit-series-description-counter"
                id="edit-series-description"
                maxLength={SERIES_DESCRIPTION_MAX}
                onChange={field.onChange}
                placeholder={tFields("descriptionPlaceholder")}
                value={field.value ?? ""}
              />
              <span
                className="ml-auto text-xs text-muted-foreground tabular-nums"
                id="edit-series-description-counter"
              >
                {(field.value ?? "").length}/{SERIES_DESCRIPTION_MAX}
              </span>
            </>
          )}
        />
      </div>

      {serverError === null ? null : (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {serverError}
        </p>
      )}

      <DialogFooter>
        <Button onClick={onDone} type="button" variant="secondary">
          {tFields("cancel")}
        </Button>
        <Button disabled={updateSeries.isPending} loading={updateSeries.isPending} type="submit">
          {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
