"use client";

import type { BookView, Nullable, ReadingQueueView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { RefetchErrorState } from "@/components/refetch-error-banner";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { Link } from "@/i18n/navigation";
import { linkSavedToast } from "@/lib/recovery-feedback";

import {
  useAddToReadingQueue,
  useReadFreshReadingQueue,
  useReadingQueue,
  useReadingQueueSync,
  useReorderReadingQueue,
} from "../api/use-reading-queue";
import { queuePositionOf, toQueuePickerItems } from "../model/queue-placement";
import { QUEUE_ADD_FAILURE_KEYS, queueAddFailure } from "../model/reading-queue-errors";
import { useAddToQueueForm } from "../model/use-add-to-queue-form";
import { useRemoveFromQueueWithUndo } from "../model/use-remove-from-queue-with-undo";
import { BookPickerLoadError } from "./book-picker";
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
  const t = useTranslations("books.details.queue.addDialog");
  const tForm = useTranslations("common.form.errors");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });
  const queue = useReadingQueue(undefined, { enabled: open });
  const removal = useRemoveFromQueueWithUndo();
  const isQueued =
    queue.data === undefined
      ? book.isInReadingQueue
      : queuePositionOf({ bookId: book.id, view: queue.data }) !== null;

  return (
    <>
      <FormDialogFrame
        {...frame}
        description={isQueued ? t("moveSubtitle") : t("subtitle")}
        onCloseAutoFocus={onCloseAutoFocus}
        size="standard"
        title={isQueued ? t("moveTitle") : t("title")}
      >
        {queue.data === undefined ? (
          <FormDialogBody>
            {queue.isLoadingError ? (
              <BookPickerLoadError message={tForm("load")} onRetry={() => void queue.refetch()} />
            ) : (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-24 w-full" />
              </div>
            )}
          </FormDialogBody>
        ) : (
          <AddToQueueForm
            {...form}
            book={book}
            context={context}
            onAdded={onAdded}
            onRemove={() => removal.request({ book, onProceed: form.onDone })}
            queue={queue.data}
            refetchError={
              queue.isError
                ? { isRetrying: queue.isFetching, onRetry: () => void queue.refetch() }
                : null
            }
          />
        )}
      </FormDialogFrame>
      <QueueRemovalConfirmDialog {...removal.confirmDialog} />
    </>
  );
}

function AddToQueueForm({
  book,
  context,
  onAdded,
  onCancel,
  onDone,
  onDraftChange,
  onRemove,
  queue,
  refetchError,
}: FormDialogControls & {
  book: BookView;
  context: AddToQueueDialogContext;
  onAdded?: () => void;
  onRemove: () => void;
  queue: ReadingQueueView;
  refetchError: Nullable<RefetchErrorState>;
}) {
  const t = useTranslations("books.details.queue.addDialog");
  const tAdd = useTranslations("readingQueue.add");
  const tForm = useTranslations("common.form");
  const tQueue = useTranslations("readingQueue");
  const add = useAddToReadingQueue();
  const reorder = useReorderReadingQueue();
  const readFreshQueue = useReadFreshReadingQueue();
  const syncAddedQueue = useReadingQueueSync("queueChanged");
  const syncMovedQueue = useReadingQueueSync("queueReordered");
  const outcome = useSubmissionOutcome();
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);

  const { count } = queue;
  const currentPosition = queuePositionOf({ bookId: book.id, view: queue });
  const form = useAddToQueueForm({
    currentBookId: currentPosition === null ? undefined : book.id,
    queueItems: toQueuePickerItems(queue.items),
  });
  const isMove = form.mode === "move";
  const { placement, position, relativeBookId, relativeSide } = form;
  const latestChoiceRef = useRef({ placement, position, relativeBookId, relativeSide });

  useEffect(() => {
    latestChoiceRef.current = { placement, position, relativeBookId, relativeSide };
  });

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: form.isDirty,
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });

  function save() {
    if (!form.isValid || form.isUnmoved || outcome.isUnresolved) return;
    setFormError(null);
    setHasUnsavedLaterInput(false);
    if (isMove) saveMove();
    else saveAdd();
  }

  function finish({ hasLaterInput, isMounted }: { hasLaterInput: boolean; isMounted: boolean }) {
    if (!isMounted) return;
    if (hasLaterInput) setHasUnsavedLaterInput(true);
    else onDone();
  }

  function reject({ isMounted, message }: { isMounted: boolean; message: string }) {
    if (isMounted) setFormError(message);
    else toast.error(message);
  }

  function saveAdd() {
    const input = form.buildInput(book.id);
    if (input === null) return;
    let verifiedQueue: ReadingQueueView | undefined;
    void outcome.submit({
      onRejected: ({ error, isMounted }) =>
        reject({ isMounted, message: tAdd(QUEUE_ADD_FAILURE_KEYS[queueAddFailure(error)]) }),
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        const savedPosition =
          result === undefined ? null : queuePositionOf({ bookId: book.id, view: result });
        linkSavedToast({
          toastId: toast.success(
            savedPosition === null
              ? tAdd("successToast")
              : tAdd("successToastPosition", { position: savedPosition }),
          ),
          write: result,
        });
        onAdded?.();
        finish({ hasLaterInput, isMounted });
      },
      readInput: () => latestChoiceRef.current,
      refreshVerified: () => syncAddedQueue(verifiedQueue),
      verify: async () => {
        verifiedQueue = await readFreshQueue();
        return queuePositionOf({ bookId: book.id, view: verifiedQueue }) !== null;
      },
      write: () => add.mutateAsync(input),
    });
  }

  function saveMove() {
    const order = form.buildOrder();
    if (order === null) return;
    let verifiedQueue: ReadingQueueView | undefined;
    void outcome.submit({
      onRejected: ({ isMounted }) => reject({ isMounted, message: tQueue("reorder.error") }),
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        linkSavedToast({ toastId: toast.success(t("moveToast")), write: result });
        finish({ hasLaterInput, isMounted });
      },
      readInput: () => latestChoiceRef.current,
      refreshVerified: () => syncMovedQueue(verifiedQueue),
      verify: async () => {
        verifiedQueue = await readFreshQueue();
        const saved = toQueuePickerItems(verifiedQueue.items);
        return saved.map(({ id }) => id).join() === order.join();
      },
      write: () => reorder.mutateAsync(order),
    });
  }

  return (
    <FormDialogForm isBusy={outcome.isBusy} onSubmit={save}>
      <FormDialogBody>
        <RefetchErrorBanner message={tForm("errors.refetch")} state={refetchError} />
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
          disabled={outcome.isBusy}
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

        {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
        {hasUnsavedLaterInput ? (
          <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
        ) : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        hint={form.isUnmoved && !outcome.isBusy ? tForm("noChanges") : undefined}
        isBusy={outcome.isBusy}
        isSubmitDisabled={!form.isValid || form.isUnmoved || outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={isMove ? t("move") : tAdd("submit")}
      >
        {isMove ? (
          <Button
            className="h-10 self-start"
            disabled={outcome.isBusy}
            onClick={onRemove}
            size="sm"
            type="button"
            variant="destructive"
          >
            <UiIcon name="x-circle" size={16} />
            {tQueue("item.remove")}
          </Button>
        ) : null}
      </FormDialogFooter>
    </FormDialogForm>
  );
}
