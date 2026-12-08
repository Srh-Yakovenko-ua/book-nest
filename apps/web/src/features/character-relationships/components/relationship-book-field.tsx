"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { Controller } from "react-hook-form";

import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { RelationshipBookStep } from "../model/relationship-book-step";
import type {
  RelationshipFormControl,
  RelationshipFormErrors,
} from "../model/relationship-form-schema";

import { RelationshipBookRow } from "./relationship-book-row";

const BOOK_FIELD = {
  errorId: "relationship-book-error",
  hintId: "relationship-book-hint",
  id: "relationship-book",
  noBook: "__none__",
  unselected: "",
} as const;

type RelationshipBookFieldProps = {
  control: RelationshipFormControl;
  error: RelationshipFormErrors["bookId"];
  hint?: string;
  noBookLabel: string;
  onBookChange: (bookId: Nullable<string>) => void;
  preferInitialFocus?: boolean;
  step: RelationshipBookStep;
};

export function RelationshipBookField({
  control,
  error,
  hint,
  noBookLabel,
  onBookChange,
  preferInitialFocus = false,
  step,
}: RelationshipBookFieldProps) {
  const t = useTranslations("relationships.editor.book");

  if (step.kind === "fixed") {
    return (
      <RelationshipBookRow
        error={error}
        label={t("current")}
        title={step.book.title ?? t("untitled")}
      />
    );
  }

  const emptyValue = step.kind === "optional" ? BOOK_FIELD.noBook : BOOK_FIELD.unselected;
  const describedBy = [
    error === undefined ? null : BOOK_FIELD.errorId,
    hint === undefined ? null : BOOK_FIELD.hintId,
  ].flatMap((id) => (id === null ? [] : [id]));

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label htmlFor={BOOK_FIELD.id}>{t("label")}</Label>
      <Controller
        control={control}
        name="bookId"
        render={({ field }) => (
          <Select
            onValueChange={(next) => onBookChange(next === BOOK_FIELD.noBook ? null : next)}
            value={field.value ?? emptyValue}
          >
            <SelectTrigger
              aria-describedby={describedBy.length === 0 ? undefined : describedBy.join(" ")}
              aria-invalid={error !== undefined}
              className="w-full data-[size=default]:h-10"
              data-relationship-autofocus={preferInitialFocus ? "" : undefined}
              id={BOOK_FIELD.id}
              onBlur={field.onBlur}
              ref={field.ref}
            >
              <SelectValue placeholder={t("placeholder")} />
            </SelectTrigger>
            <SelectContent>
              {step.kind === "optional" ? (
                <SelectItem value={BOOK_FIELD.noBook}>{noBookLabel}</SelectItem>
              ) : null}
              {step.options.map((book) => (
                <SelectItem key={book.id} value={book.id}>
                  {book.title ?? t("untitled")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
      {hint === undefined ? null : (
        <p className="text-xs text-muted-foreground" id={BOOK_FIELD.hintId}>
          {hint}
        </p>
      )}
      <FieldError error={error} id={BOOK_FIELD.errorId} />
    </div>
  );
}
