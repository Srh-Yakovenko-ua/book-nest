"use client";

import type { BookView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { ReadingIntent } from "../model/book-reading-action";

import { useBook } from "../api/use-book";
import { AddToQueueDialog } from "./add-to-queue-dialog";
import { ChangeReadingStatusDialog } from "./change-reading-status-dialog";
import { UpdateReadingProgressDialog } from "./update-reading-progress-dialog";

type SingleBookDialogProps = {
  bookId: string;
  onClose: () => void;
  title: string;
};

export function SingleBookQueueDialog({
  bookId,
  onClose,
  onSuccess,
  title,
}: SingleBookDialogProps & { onSuccess?: () => void }) {
  const t = useTranslations("books.library.actions");

  return (
    <CanonicalBookGate
      bookId={bookId}
      onClose={onClose}
      render={(book) => (
        <AddToQueueDialog book={book} onAdded={onSuccess} onOpenChange={closeOn(onClose)} open />
      )}
      title={title}
      waitingTitle={t("addToQueue")}
    />
  );
}

export function SingleBookReadingDialog({
  bookId,
  intent,
  onClose,
  onSuccess,
  title,
}: SingleBookDialogProps & { intent: ReadingIntent; onSuccess?: () => void }) {
  const tIntents = useTranslations("books.details.reading.intents");

  return (
    <CanonicalBookGate
      bookId={bookId}
      onClose={onClose}
      render={(book) => {
        if (intent === "progress") {
          return (
            <UpdateReadingProgressDialog
              book={book}
              onOpenChange={closeOn(onClose)}
              onSuccess={onSuccess}
              open
            />
          );
        }
        return (
          <ChangeReadingStatusDialog
            book={book}
            intent={intent}
            onOpenChange={closeOn(onClose)}
            onSuccess={onSuccess}
            open
          />
        );
      }}
      title={title}
      waitingTitle={tIntents(intent)}
    />
  );
}

function CanonicalBookGate({
  bookId,
  onClose,
  render,
  title,
  waitingTitle,
}: SingleBookDialogProps & {
  render: (book: BookView) => ReactNode;
  waitingTitle: string;
}) {
  const t = useTranslations("books.library.singleBook");
  const book = useBook(bookId);

  if (book.data !== undefined) return render(book.data);

  return (
    <Dialog onOpenChange={closeOn(onClose)} open>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{waitingTitle}</DialogTitle>
          <DialogDescription>{title}</DialogDescription>
        </DialogHeader>
        {book.isError ? (
          <p className="text-sm text-error" role="alert">
            {t("loadFailed")}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">
            {t("loading")}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function closeOn(onClose: () => void) {
  return (open: boolean) => {
    if (!open) onClose();
  };
}
