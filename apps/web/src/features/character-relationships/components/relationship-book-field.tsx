"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Controller } from "react-hook-form";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useIsTextClamped } from "@/hooks/use-is-text-clamped";
import { cn } from "@/lib/utils";

import type { RelationshipBookStep } from "../model/relationship-book-step";
import type {
  RelationshipFormControl,
  RelationshipFormErrors,
} from "../model/relationship-form-schema";

const BOOK_FIELD = {
  errorId: "relationship-book-error",
  id: "relationship-book",
  noBook: "__none__",
  unselected: "",
} as const;

type RelationshipBookFieldProps = {
  control: RelationshipFormControl;
  error: RelationshipFormErrors["bookId"];
  noBookLabel: string;
  onBookChange: (bookId: Nullable<string>) => void;
  preferInitialFocus?: boolean;
  step: RelationshipBookStep;
};

type TitleDisclosure = "collapsed" | "expanded";

export function RelationshipBookField({
  control,
  error,
  noBookLabel,
  onBookChange,
  preferInitialFocus = false,
  step,
}: RelationshipBookFieldProps) {
  const t = useTranslations("relationships.editor.book");

  if (step.kind === "fixed") {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <RelationshipBookContext key={step.book.title} title={step.book.title ?? t("current")} />
        <FieldError error={error} id={BOOK_FIELD.errorId} />
      </div>
    );
  }

  const emptyValue = step.kind === "optional" ? BOOK_FIELD.noBook : BOOK_FIELD.unselected;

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
              aria-describedby={error ? BOOK_FIELD.errorId : undefined}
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
      <FieldError error={error} id={BOOK_FIELD.errorId} />
    </div>
  );
}

function RelationshipBookContext({ title }: { title: string }) {
  const t = useTranslations("relationships.editor.book");
  const titleId = useId();
  const [titleDisclosure, setTitleDisclosure] = useState<Nullable<TitleDisclosure>>(null);
  const { isClamped, ref } = useIsTextClamped<HTMLSpanElement>(title);
  const isTitleExpanded = titleDisclosure === "expanded";
  const hasToggledTitle = titleDisclosure !== null;

  return (
    <div className="flex min-w-0 items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
      <UiIcon aria-hidden className="mt-0.5 shrink-0 text-icon" name="book" size={16} />
      <span className="shrink-0 text-muted-foreground">{t("label")}</span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span
          className={cn(
            "max-w-full font-medium break-words text-foreground",
            !isTitleExpanded && "line-clamp-2",
          )}
          id={titleId}
          ref={ref}
        >
          {title}
        </span>
        {isClamped || hasToggledTitle ? (
          <Button
            aria-controls={titleId}
            aria-expanded={isTitleExpanded}
            className="relative h-auto px-0 after:absolute after:inset-x-0 after:-inset-y-3.5"
            onClick={() => setTitleDisclosure(isTitleExpanded ? "collapsed" : "expanded")}
            size="xs"
            type="button"
            variant="link"
          >
            {t("showFullTitle")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
