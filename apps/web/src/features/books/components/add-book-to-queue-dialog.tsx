"use client";

import type { BookView, Nullable, ReadingQueueView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { BrowsedOptions } from "@/components/single-select-picker";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { PickerNoEntities } from "@/components/picker-no-entities";
import { Label } from "@/components/ui/label";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { linkSavedToast } from "@/lib/recovery-feedback";

import type { QueueAddBlock } from "../model/book-reading-action";
import type { BookSelectOption } from "../model/book-select-option";
import type { QueuePickerItem } from "../model/queue-placement";

import { useLibraryPresence } from "../api/use-library-presence";
import {
  useAddToReadingQueue,
  useReadFreshReadingQueue,
  useReadingQueueSummary,
  useReadingQueueSync,
} from "../api/use-reading-queue";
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
  const t = useTranslations("readingQueue.add");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...frame}
      description={t("description")}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={t("title")}
    >
      <AddBookToQueueForm {...form} queueItems={queueItems} />
    </FormDialogFrame>
  );
}

function AddBookToQueueForm({
  onCancel,
  onDone,
  onDraftChange,
  queueItems,
}: FormDialogControls & { queueItems: QueuePickerItem[] }) {
  const t = useTranslations("readingQueue.add");
  const tBooks = useTranslations("books");
  const tForm = useTranslations("common.form");
  const add = useAddToReadingQueue();
  const library = useLibraryPresence();
  const queueSummary = useReadingQueueSummary();
  const labels = useBookPickerLabels();
  const form = useAddToQueueForm({ queueItems });
  const readFreshQueue = useReadFreshReadingQueue();
  const syncQueue = useReadingQueueSync("queueChanged");
  const outcome = useSubmissionOutcome();
  const [selectedBook, setSelectedBook] = useState<Nullable<BookSelectOption>>(null);
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);
  const selectedBookId = selectedBook?.id ?? null;
  const latestInputRef = useRef<unknown>(null);

  useEffect(() => {
    latestInputRef.current = selectedBookId === null ? null : form.buildInput(selectedBookId);
  });

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: selectedBook !== null,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });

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

  function save() {
    if (selectedBook === null || outcome.isUnresolved) return;
    const input = form.buildInput(selectedBook.id);
    if (input === null) return;
    let verifiedQueue: ReadingQueueView | undefined;
    setFormError(null);
    setHasUnsavedLaterInput(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        const message = t(QUEUE_ADD_FAILURE_KEYS[queueAddFailure(error)]);
        if (isMounted) setFormError(message);
        else toast.error(message);
      },
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        const position =
          result === undefined ? null : queuePositionOf({ bookId: input.bookId, view: result });
        linkSavedToast({
          toastId: toast.success(
            position === null ? t("successToast") : t("successToastPosition", { position }),
          ),
          write: result,
        });
        if (!isMounted) return;
        if (hasLaterInput && latestInputRef.current !== null) setHasUnsavedLaterInput(true);
        else onDone();
      },
      readInput: () => latestInputRef.current,
      refreshVerified: () => syncQueue(verifiedQueue),
      verify: async () => {
        verifiedQueue = await readFreshQueue();
        return queuePositionOf({ bookId: input.bookId, view: verifiedQueue }) !== null;
      },
      write: () => add.mutateAsync(input),
    });
  }

  return (
    <FormDialogForm isBusy={outcome.isBusy} onSubmit={save}>
      <FormDialogBody>
        <div className="flex flex-col gap-2">
          <Label htmlFor={QUEUE_BOOK_FIELD.id} id={QUEUE_BOOK_FIELD.labelId}>
            {tBooks("singlePicker.label")}
          </Label>
          <BookSingleSelectPicker
            blockedReason={blockedReason}
            disabled={outcome.isBusy}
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
            disabled={outcome.isBusy}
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

        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasUnsavedLaterInput ? (
          <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
        ) : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={outcome.isBusy}
        isSubmitDisabled={selectedBook === null || !form.isValid || outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={t("submit")}
      />
    </FormDialogForm>
  );
}
