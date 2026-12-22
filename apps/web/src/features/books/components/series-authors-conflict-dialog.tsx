"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { type AuthorSelection, authorSelectionKey } from "../model/create-book-form";

type AuthorListProps = {
  authors: readonly AuthorSelection[];
  heading: string;
};

type SeriesAuthorsConflictDialogProps = {
  bookAuthors: readonly AuthorSelection[];
  onCloseAutoFocus: (event: Event) => void;
  onKeepBookAuthors: () => void;
  onUseSeriesAuthors: () => void;
  open: boolean;
  seriesAuthors: readonly AuthorSelection[];
};

export function SeriesAuthorsConflictDialog({
  bookAuthors,
  onCloseAutoFocus,
  onKeepBookAuthors,
  onUseSeriesAuthors,
  open,
  seriesAuthors,
}: SeriesAuthorsConflictDialogProps) {
  const t = useTranslations("books.series.authorsConflict");

  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!next) onKeepBookAuthors();
      }}
      open={open}
    >
      <AlertDialogContent
        className="w-[calc(100%-2rem)] data-[size=sm]:sm:max-w-md"
        onCloseAutoFocus={onCloseAutoFocus}
        size="sm"
      >
        <AlertDialogHeader>
          <AlertDialogMedia>
            <UiIcon name="alert-triangle" size={24} />
          </AlertDialogMedia>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("description")}</AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
          <AuthorList authors={bookAuthors} heading={t("bookAuthors")} />
          <AuthorList authors={seriesAuthors} heading={t("seriesAuthors")} />
        </div>
        <AlertDialogFooter className="flex-col group-data-[size=sm]/alert-dialog-content:flex">
          <AlertDialogCancel>{t("keepMine")}</AlertDialogCancel>
          <AlertDialogAction onClick={onUseSeriesAuthors}>{t("useSeries")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AuthorList({ authors, heading }: AuthorListProps) {
  const headingId = useId();

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-xs text-muted-foreground" id={headingId}>
        {heading}
      </p>
      <ul aria-labelledby={headingId} className="flex min-w-0 flex-col gap-0.5">
        {authors.map((author) => (
          <li className="wrap-anywhere text-foreground" key={authorSelectionKey(author)}>
            {author.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
