"use client";

import type { BookView } from "@app/shared";
import type { FormEvent } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Link } from "@/i18n/navigation";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";
import { focusFirstDialogField, keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";
import { linkSavedToast } from "@/lib/recovery-feedback";

import {
  useAddToReadingQueue,
  useReadingQueue,
  useReorderReadingQueue,
} from "../api/use-reading-queue";
import { queuePositionOf, toQueuePickerItems } from "../model/queue-placement";
import { QUEUE_ADD_FAILURE_KEYS, queueAddFailure } from "../model/reading-queue-errors";
import { useAddToQueueForm } from "../model/use-add-to-queue-form";
import { useRemoveFromQueueWithUndo } from "../model/use-remove-from-queue-with-undo";
import { QueueBookPreview } from "./queue-book-preview";
import { QueuePositionField } from "./queue-position-field";
import { QueueRemovalConfirmDialog } from "./queue-removal-confirm-dialog";

type AddToQueueDialogContext = "detail" | "list";

type AddToQueueDialogProps = {
  book: BookView;
  context?: AddToQueueDialogContext;
  onAdded?: () => void;
  onCloseAutoFocus?: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function AddToQueueDialog({
  book,
  context = "list",
  onAdded,
  onCloseAutoFocus,
  onOpenChange,
  open,
}: AddToQueueDialogProps) {
  const removal = useRemoveFromQueueWithUndo();
  const [isSaving, setIsSaving] = useState(false);

  return (
    <>
      <Dialog
        onOpenChange={(next) => {
          if (!next && isSaving) return;
          onOpenChange(next);
        }}
        open={open}
      >
        <DialogContent
          aria-busy={isSaving}
          className="sm:max-w-md"
          onCloseAutoFocus={onCloseAutoFocus}
          onOpenAutoFocus={(event) => {
            keepFocusInDialogWhileDisabled(event);
            focusFirstDialogField(event);
          }}
          showCloseButton={!isSaving}
        >
          {open ? (
            <AddToQueueForm
              book={book}
              context={context}
              onAdded={onAdded}
              onDone={() => onOpenChange(false)}
              onPendingChange={setIsSaving}
              onRemove={() => removal.request({ book, onProceed: () => onOpenChange(false) })}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <QueueRemovalConfirmDialog {...removal.confirmDialog} />
    </>
  );
}

function AddToQueueForm({
  book,
  context,
  onAdded,
  onDone,
  onPendingChange,
  onRemove,
}: {
  book: BookView;
  context: AddToQueueDialogContext;
  onAdded?: () => void;
  onDone: () => void;
  onPendingChange: (isPending: boolean) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("books.details.queue.addDialog");
  const tAdd = useTranslations("readingQueue.add");
  const tQueue = useTranslations("readingQueue");
  const queue = useReadingQueue();
  const queueItems = toQueuePickerItems(queue.data?.items ?? []);
  const count = queue.data?.count ?? 0;

  const currentPosition = queueItems.find((item) => item.id === book.id)?.position ?? null;
  const form = useAddToQueueForm({
    currentBookId: currentPosition === null ? undefined : book.id,
    queueItems,
  });

  const add = useAddToReadingQueue();
  const reorder = useReorderReadingQueue();
  const isMove = form.mode === "move";
  const isBusy = queue.isPending || add.isPending || reorder.isPending;
  const inFlight = useRef(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || isBusy) return;
    if (isMove) return submitMove();
    submitAdd();
  }

  function submitAdd() {
    const input = form.buildInput(book.id);
    if (input === null) return;
    const scope = captureSession();
    inFlight.current = true;
    onPendingChange(true);
    void add
      .mutateAsync(input)
      .then(
        (view) => {
          const position = queuePositionOf({ bookId: book.id, view });
          linkSavedToast({
            toastId: toast.success(
              position === null ? tAdd("successToast") : tAdd("successToastPosition", { position }),
            ),
            write: view,
          });
          onAdded?.();
          onDone();
        },
        (error: unknown) => {
          if (!isCurrentSession(scope)) return;
          toast.error(tAdd(QUEUE_ADD_FAILURE_KEYS[queueAddFailure(error)]));
        },
      )
      .finally(() => {
        inFlight.current = false;
        onPendingChange(false);
      });
  }

  function submitMove() {
    const order = form.buildOrder();
    if (order === null) return;
    const scope = captureSession();
    inFlight.current = true;
    onPendingChange(true);
    void reorder
      .mutateAsync(order)
      .then(
        (view) => {
          linkSavedToast({ toastId: toast.success(t("moveToast")), write: view });
          onDone();
        },
        () => {
          if (isCurrentSession(scope)) toast.error(tQueue("reorder.error"));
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
        <DialogTitle>{isMove ? t("moveTitle") : t("title")}</DialogTitle>
        <DialogDescription>{isMove ? t("moveSubtitle") : t("subtitle")}</DialogDescription>
      </DialogHeader>

      <p className="text-sm text-muted-foreground">
        {count > 0 ? t("queueState", { count }) : t("queueEmpty")}
      </p>

      {isMove && currentPosition !== null ? (
        <p className="rounded-lg bg-secondary/50 px-3 py-2 text-sm text-foreground">
          {t("alreadyInQueue", { position: currentPosition })}
        </p>
      ) : null}

      {context === "list" ? <QueueBookPreview book={book} /> : null}

      <QueuePositionField
        candidates={form.relativeCandidates}
        disabled={isBusy}
        error={form.error}
        idPrefix="details-add-queue-position"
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

      {count > 0 ? (
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <UiIcon className="mt-0.5 shrink-0" name="info" size={14} />
          <span>
            {t.rich("reorderHint", {
              link: (chunks) => (
                <Link
                  className="text-primary underline-offset-2 hover:underline"
                  href="/reading-queue"
                  rel="noopener"
                  target="_blank"
                >
                  {chunks}
                </Link>
              ),
            })}
          </span>
        </p>
      ) : null}

      <DialogFooter>
        {isMove ? (
          <Button
            className="sm:mr-auto"
            disabled={isBusy}
            onClick={onRemove}
            type="button"
            variant="destructive"
          >
            <UiIcon name="x-circle" size={16} />
            {tQueue("item.remove")}
          </Button>
        ) : null}
        <Button disabled={isBusy} onClick={onDone} type="button" variant="secondary">
          {tAdd("cancel")}
        </Button>
        <Button disabled={isBusy || !form.isValid} loading={isBusy} type="submit">
          {submitLabel()}
        </Button>
      </DialogFooter>
    </form>
  );

  function submitLabel(): string {
    if (isMove) return reorder.isPending ? t("moving") : t("move");
    return add.isPending ? tAdd("submitting") : tAdd("submit");
  }
}
