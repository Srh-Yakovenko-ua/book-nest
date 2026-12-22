"use client";

import type { BookView, EditBookGuardKey } from "@app/shared";
import type { Control, UseFormGetValues } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { useWatch } from "react-hook-form";

import { UiIcon } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { focusOnMount } from "@/lib/focus-on-mount";

import type { BookEditConflict } from "../model/book-edit-conflict";
import type { CreateBookFormValues } from "../model/create-book-form";

import { type BookEditSnapshot, useBookEditGroupText } from "../hooks/use-book-edit-group-text";
import { bookViewToFormState } from "../model/book-view-to-form";

export type BookEditChoice = "current" | "mine";

type BookEditConflictNoticeProps = {
  book: BookView;
  conflict: BookEditConflict;
  control: Control<CreateBookFormValues>;
  getValues: UseFormGetValues<CreateBookFormValues>;
  mySelections: Omit<BookEditSnapshot, "values">;
  onResolve: (resolution: { choice: BookEditChoice; guardKey: EditBookGuardKey }) => void;
  onReview: () => void;
};

type ConflictRowProps = {
  bookId: string;
  label: string;
  onResolve: (choice: BookEditChoice) => void;
  values: ConflictRowValues;
};

type ConflictRowValues =
  { current: string; kind: "readable"; mine: string } | { kind: "unreadable" };

export function BookEditConflictNotice({
  book,
  conflict,
  control,
  getValues,
  mySelections,
  onResolve,
  onReview,
}: BookEditConflictNoticeProps) {
  const t = useTranslations("books.editConflict");
  const tFilters = useTranslations("common.filters");
  const titleId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const { groupLabel, groupText } = useBookEditGroupText({
    bookLists: book.lists,
    selectedListIds: getValues("listIds") ?? [],
  });
  useWatch({ control });

  const current: BookEditSnapshot = bookViewToFormState(book);
  const mine: BookEditSnapshot = { ...mySelections, values: getValues() };

  function rowValues(guardKey: EditBookGuardKey): ConflictRowValues {
    const currentText = groupText({ guardKey, snapshot: current });
    const mineText = groupText({ guardKey, snapshot: mine });
    if (currentText === null || mineText === null) return { kind: "unreadable" };
    return { current: currentText, kind: "readable", mine: mineText };
  }

  function focusTitle() {
    containerRef.current?.querySelector("h2")?.focus();
  }

  function resolve({ choice, guardKey }: { choice: BookEditChoice; guardKey: EditBookGuardKey }) {
    focusTitle();
    onResolve({ choice, guardKey });
  }

  function review() {
    focusTitle();
    onReview();
  }

  return (
    <Alert
      aria-labelledby={titleId}
      className="border-error bg-error-soft p-4"
      ref={containerRef}
      role="region"
    >
      <UiIcon className="text-error" name="alert-circle" size={16} />
      <div className="col-start-2 flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2
            className="font-heading text-base font-medium text-foreground outline-none"
            id={titleId}
            ref={focusOnMount}
            tabIndex={-1}
          >
            {t("title")}
          </h2>
          <AlertDescription className="text-foreground">{t("description")}</AlertDescription>
          <p className="font-medium text-foreground" role="status">
            {conflict.review === "failed" ? tFilters("loadError") : null}
          </p>
        </div>

        {conflict.review === "ready" ? (
          <div className="flex flex-col gap-3">
            {conflict.guardKeys.map((guardKey) => (
              <ConflictRow
                bookId={book.id}
                key={guardKey}
                label={groupLabel(guardKey)}
                onResolve={(choice) => resolve({ choice, guardKey })}
                values={rowValues(guardKey)}
              />
            ))}
          </div>
        ) : (
          <Button
            className="self-start max-sm:min-h-11"
            loading={conflict.review === "loading"}
            onClick={review}
            type="button"
            variant="outline"
          >
            {t("review")}
          </Button>
        )}
      </div>
    </Alert>
  );
}

function ConflictRow({ bookId, label, onResolve, values }: ConflictRowProps) {
  const t = useTranslations("books.editConflict");
  const rowId = useId();
  const labelId = `${rowId}-label`;
  const currentId = `${rowId}-current`;
  const mineId = `${rowId}-mine`;
  const isReadable = values.kind === "readable";

  return (
    <div
      aria-labelledby={labelId}
      className="flex min-w-0 flex-col gap-3 rounded-md border border-border bg-card p-3"
      role="group"
    >
      <h3 className="text-sm font-medium text-foreground" id={labelId}>
        {label}
      </h3>
      {isReadable ? (
        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs text-muted-foreground">{t("currentValue")}</dt>
            <dd
              className="max-h-48 overflow-y-auto text-sm wrap-break-word whitespace-pre-line text-foreground"
              id={currentId}
            >
              {values.current}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs text-muted-foreground">{t("myValue")}</dt>
            <dd
              className="max-h-48 overflow-y-auto text-sm wrap-break-word whitespace-pre-line text-foreground"
              id={mineId}
            >
              {values.mine}
            </dd>
          </div>
        </dl>
      ) : (
        <Link
          className="self-start text-sm text-primary underline underline-offset-4"
          href={`/books/${bookId}`}
          rel="noopener"
          target="_blank"
        >
          {t("review")}
        </Link>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          aria-describedby={isReadable ? currentId : labelId}
          className="max-sm:min-h-11"
          onClick={() => onResolve("current")}
          type="button"
          variant="outline"
        >
          {t("keepCurrent")}
        </Button>
        <Button
          aria-describedby={isReadable ? mineId : labelId}
          className="max-sm:min-h-11"
          onClick={() => onResolve("mine")}
          type="button"
          variant="outline"
        >
          {t("useMine")}
        </Button>
      </div>
    </div>
  );
}
