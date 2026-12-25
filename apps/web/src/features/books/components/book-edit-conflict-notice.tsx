"use client";

import type { BookView, EditBookGuardKey } from "@app/shared";
import type { Control, UseFormGetValues } from "react-hook-form";

import { useTranslations } from "next-intl";
import { useId, useRef } from "react";
import { useWatch } from "react-hook-form";

import {
  type EditConflictChoice,
  EditConflictRow,
  type EditConflictValues,
} from "@/components/edit-conflict-row";
import { UiIcon } from "@/components/icons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { focusOnMount } from "@/lib/focus-on-mount";

import type { BookEditConflict } from "../model/book-edit-conflict";
import type { CreateBookFormValues } from "../model/create-book-form";

import { type BookEditSnapshot, useBookEditGroupText } from "../hooks/use-book-edit-group-text";
import { bookViewToFormState } from "../model/book-view-to-form";

type BookEditConflictNoticeProps = {
  book: BookView;
  conflict: BookEditConflict;
  control: Control<CreateBookFormValues>;
  getValues: UseFormGetValues<CreateBookFormValues>;
  mySelections: Omit<BookEditSnapshot, "values">;
  onResolve: (resolution: { choice: EditConflictChoice; guardKey: EditBookGuardKey }) => void;
  onReview: () => void;
};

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

  function rowValues(guardKey: EditBookGuardKey): EditConflictValues {
    const currentText = groupText({ guardKey, snapshot: current });
    const mineText = groupText({ guardKey, snapshot: mine });
    if (currentText === null || mineText === null) return { kind: "unreadable" };
    return { current: currentText, kind: "readable", mine: mineText };
  }

  function focusTitle() {
    containerRef.current?.querySelector("h2")?.focus();
  }

  function resolve({
    choice,
    guardKey,
  }: {
    choice: EditConflictChoice;
    guardKey: EditBookGuardKey;
  }) {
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
            className="font-sans text-base font-semibold text-foreground outline-none"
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
              <EditConflictRow
                key={guardKey}
                label={groupLabel(guardKey)}
                onResolve={(choice) => resolve({ choice, guardKey })}
                recordHref={`/books/${book.id}`}
                values={rowValues(guardKey)}
              />
            ))}
          </div>
        ) : (
          <Button
            className="self-start max-sm:min-h-11"
            loading={conflict.review === "loading"}
            onClick={review}
            size="card"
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
