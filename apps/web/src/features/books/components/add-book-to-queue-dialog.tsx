"use client";

import type { BookView, Nullable } from "@app/shared";
import type { FormEvent, ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { BrowsedOptions } from "@/components/single-select-picker";

import { PickerNoEntities } from "@/components/picker-no-entities";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
import { focusFirstDialogField, keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { QueueAddBlock } from "../model/book-reading-action";
import type { BookSelectOption } from "../model/book-select-option";
import type { QueuePickerItem } from "../model/queue-placement";

import { useLibraryPresence } from "../api/use-library-presence";
import { useAddToReadingQueue, useReadingQueueSummary } from "../api/use-reading-queue";
import { BOOK_CREATE_PATH } from "../model/book-create-href";
import { queueAddBlock } from "../model/book-reading-action";
import { toBookSelectOption } from "../model/book-select-option";
import { queuePositionOf } from "../model/queue-placement";
import { QUEUE_ADD_FAILURE_KEYS, queueAddFailure } from "../model/reading-queue-errors";
import { useAddToQueueForm } from "../model/use-add-to-queue-form";
import { useBookPickerLabels } from "../model/use-book-picker-labels";
import { BookSingleSelectPicker } from "./book-single-select-picker";
import { QueuePositionField } from "./queue-position-field";

const QUEUE_BOOK_FIELD = {
  id: "add-queue-book",
  labelId: "add-queue-book-label",
} as const;

type AddBookToQueueDialogProps = {
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  queueItems: QueuePickerItem[];
};

export function AddBookToQueueDialog({
  onCloseAutoFocus,
  onOpenChange,
  open,
  queueItems,
}: AddBookToQueueDialogProps) {
  const [isSaving, setIsSaving] = useState(false);

  const tCommon = useTranslations("common");

  return (
    <Dialog
      onOpenChange={(next) => {
        if (!next && isSaving) return;
        onOpenChange(next);
      }}
      open={open}
    >
      <DialogContent
        aria-busy={isSaving}
        className="sm:max-w-lg"
        closeLabel={tCommon("close")}
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={(event) => {
          keepFocusInDialogWhileDisabled(event);
          focusFirstDialogField(event);
        }}
        showCloseButton={!isSaving}
      >
        {open ? (
          <AddBookToQueueForm
            onDone={() => onOpenChange(false)}
            onPendingChange={setIsSaving}
            queueItems={queueItems}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function AddBookToQueueForm({
  onDone,
  onPendingChange,
  queueItems,
}: {
  onDone: () => void;
  onPendingChange: (isPending: boolean) => void;
  queueItems: QueuePickerItem[];
}) {
  const t = useTranslations("readingQueue.add");
  const tBooks = useTranslations("books");
  const add = useAddToReadingQueue();
  const library = useLibraryPresence();
  const queueSummary = useReadingQueueSummary();
  const labels = useBookPickerLabels();
  const form = useAddToQueueForm({ queueItems });
  const inFlight = useRef(false);

  const [selectedBook, setSelectedBook] = useState<Nullable<BookSelectOption>>(null);
  const blockLabels = {
    alreadyQueued: t("alreadyInQueue"),
    closedStatus: t("unavailableForStatus"),
    readingNow: t("alreadyReading"),
  } satisfies Record<QueueAddBlock, string>;

  function blockedReason(book: BookView): Nullable<string> {
    const block = queueAddBlock({ queued: book.isInReadingQueue, status: book.readingStatus });
    return block === null ? null : blockLabels[block];
  }

  function noticeFor({ optionCount, selectableCount }: BrowsedOptions): ReactNode {
    if (library.kind !== "ready") return null;
    if (library.total === 0 && optionCount === 0) {
      return (
        <PickerNoEntities
          action={{ href: BOOK_CREATE_PATH, icon: "plus", label: tBooks("firstBook.cta") }}
          message={t("noBooks")}
        />
      );
    }
    const isAllQueued =
      queueSummary.data !== undefined && queueSummary.data.totalCount >= library.total;
    if (!isAllQueued || selectableCount > 0) return null;
    return (
      <PickerNoEntities
        action={{ href: BOOK_CREATE_PATH, icon: "plus", label: t("addNewBook") }}
        message={t("allQueued")}
      />
    );
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || add.isPending) return;
    if (selectedBook === null) return;
    const input = form.buildInput(selectedBook.id);
    if (input === null) return;
    const scope = captureSession();
    inFlight.current = true;
    onPendingChange(true);
    void add
      .mutateAsync(input)
      .then(
        (view) => {
          const position = queuePositionOf({ bookId: selectedBook.id, view });
          linkSavedToast({
            toastId: toast.success(
              position === null ? t("successToast") : t("successToastPosition", { position }),
            ),
            write: view,
          });
          onDone();
        },
        (error: unknown) => {
          if (!isCurrentSession(scope)) return;
          toast.error(t(QUEUE_ADD_FAILURE_KEYS[queueAddFailure(error)]));
        },
      )
      .finally(() => {
        inFlight.current = false;
        onPendingChange(false);
      });
  }

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={onSubmit}>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2">
        <Label htmlFor={QUEUE_BOOK_FIELD.id} id={QUEUE_BOOK_FIELD.labelId}>
          {tBooks("singlePicker.label")}
        </Label>
        <BookSingleSelectPicker
          blockedReason={blockedReason}
          disabled={add.isPending}
          id={QUEUE_BOOK_FIELD.id}
          labelledBy={QUEUE_BOOK_FIELD.labelId}
          labels={labels}
          onChange={(book) => setSelectedBook(toBookSelectOption(book))}
          renderBrowseNotice={noticeFor}
          required
          value={selectedBook}
        />
      </div>

      {selectedBook === null ? null : (
        <QueuePositionField
          candidates={form.relativeCandidates}
          disabled={add.isPending}
          error={form.error}
          idPrefix="add-queue-position"
          maxPosition={form.maxPosition}
          onPlacementChange={form.setPlacement}
          onPositionChange={form.setPosition}
          onRelativeBookChange={form.setRelativeBookId}
          onRelativeSideChange={form.setRelativeSide}
          outcome={form.outcome}
          placement={form.placement}
          position={form.position}
          queueLength={form.queueLength}
          relativeBookId={form.relativeBookId}
          relativeSide={form.relativeSide}
        />
      )}

      <DialogFooter>
        <Button disabled={add.isPending} onClick={onDone} type="button" variant="secondary">
          {t("cancel")}
        </Button>
        <Button
          disabled={selectedBook === null || add.isPending || !form.isValid}
          loading={add.isPending}
          type="submit"
        >
          {add.isPending ? t("submitting") : t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
