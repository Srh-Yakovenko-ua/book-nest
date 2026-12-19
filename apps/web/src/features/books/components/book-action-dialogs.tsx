"use client";

import type {
  BulkActionResult,
  BulkOwnershipTarget,
  Nullable,
  OwnershipStatus,
  ReadingStatus,
} from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { assertNever } from "@/lib/assert-never";

import type {
  BookActionTarget,
  LibraryActions,
  PendingBookAction,
} from "../model/book-card-actions";

import { bulkActionOutcome, isSelectionTarget, targetBookIds } from "../model/book-card-actions";
import { BookListDialog } from "./book-list-dialog";
import { BookListMembershipDialog } from "./book-list-membership-dialog";
import { BookOwnershipChooser } from "./book-ownership-chooser";
import { BookReadingStatusDialog } from "./book-reading-status-dialog";
import { BookTagsDialog } from "./book-tags-dialog";
import { BulkOwnershipStatusDialog } from "./bulk-ownership-status-dialog";
import { DeleteBookDialog } from "./delete-book-dialog";
import { QueueRemovalConfirmDialog } from "./queue-removal-confirm-dialog";
import { SingleBookQueueDialog, SingleBookReadingDialog } from "./single-book-action-dialogs";

type BookActionDialogsProps = {
  actions: LibraryActions;
  knownOwnership: ReadonlyMap<string, OwnershipStatus>;
  onClearSelection: () => void;
  onClose: () => void;
  pending: Nullable<PendingBookAction>;
};

type RunOnTarget = (bookIds: readonly string[]) => Promise<BulkActionResult>;

export function BookActionDialogs({
  actions,
  knownOwnership,
  onClearSelection,
  onClose,
  pending,
}: BookActionDialogsProps) {
  const applying = useRef<Nullable<{ attempt: Promise<void>; pending: PendingBookAction }>>(null);

  if (pending === null) return null;

  const action = pending;
  const { target } = action;

  function closeOnDismiss(open: boolean) {
    if (!open) onClose();
  }

  function clearProcessedSelection() {
    if (isSelectionTarget(target)) onClearSelection();
  }

  function apply(run: RunOnTarget): Promise<void> {
    const inFlight = applying.current;
    if (inFlight !== null && inFlight.pending === action) return inFlight.attempt;
    const bookIds = targetBookIds(target);
    const attempt = run(bookIds)
      .then((result) => {
        const outcome = bulkActionOutcome({ requested: bookIds.length, result });
        if (outcome === "all") clearProcessedSelection();
      })
      .finally(() => {
        if (applying.current?.attempt === attempt) applying.current = null;
      });
    applying.current = { attempt, pending: action };
    return attempt;
  }

  switch (pending.type) {
    case "delete":
      return (
        <PendingDeleteDialog
          onClose={onClose}
          onConfirm={() => apply(actions.onDelete)}
          target={target}
        />
      );
    case "list":
      if (target.kind === "single") {
        return (
          <BookListMembershipDialog
            bookId={target.bookId}
            onOpenChange={closeOnDismiss}
            onSuccess={clearProcessedSelection}
            open
          />
        );
      }
      return (
        <BookListDialog
          bookCount={target.bookIds.length}
          onConfirm={(input) => apply((bookIds) => actions.onAddToList({ bookIds, ...input }))}
          onOpenChange={closeOnDismiss}
          open
        />
      );
    case "ownership":
      if (target.kind === "single") {
        return (
          <BookOwnershipChooser
            onClose={onClose}
            onSuccess={clearProcessedSelection}
            target={target}
          />
        );
      }
      return (
        <BulkOwnershipStatusDialog
          bookCount={target.bookIds.length}
          onConfirm={(ownershipStatus: BulkOwnershipTarget) =>
            apply((bookIds) => actions.onChangeOwnership({ bookIds, ownershipStatus }))
          }
          onOpenChange={closeOnDismiss}
          open
          sourceStatuses={knownSourceStatuses({ bookIds: target.bookIds, knownOwnership })}
        />
      );
    case "queue":
      return (
        <SingleBookQueueDialog
          bookId={pending.target.bookId}
          onClose={onClose}
          onSuccess={clearProcessedSelection}
          title={pending.target.title}
        />
      );
    case "queueRemoval": {
      const { bookId } = pending.target;
      return (
        <PendingQueueRemovalDialog
          onClose={onClose}
          onConfirm={() => actions.onRemoveFromQueue(bookId)}
        />
      );
    }
    case "reading":
      if (target.kind === "single") {
        return (
          <SingleBookReadingDialog
            bookId={target.bookId}
            intent={pending.intent}
            onClose={onClose}
            onSuccess={clearProcessedSelection}
            title={target.title}
          />
        );
      }
      return (
        <BookReadingStatusDialog
          bookCount={target.bookIds.length}
          onConfirm={(readingStatus: ReadingStatus) =>
            apply((bookIds) => actions.onChangeReadingStatus({ bookIds, readingStatus }))
          }
          onOpenChange={closeOnDismiss}
          open
        />
      );
    case "tags":
      return (
        <BookTagsDialog
          bookCount={targetBookIds(target).length}
          onConfirm={(tags) => apply((bookIds) => actions.onAddTags({ bookIds, tags }))}
          onOpenChange={closeOnDismiss}
          open
        />
      );
    default:
      return assertNever(pending);
  }
}

function knownSourceStatuses({
  bookIds,
  knownOwnership,
}: {
  bookIds: readonly string[];
  knownOwnership: ReadonlyMap<string, OwnershipStatus>;
}): Nullable<OwnershipStatus[]> {
  const statuses: OwnershipStatus[] = [];
  for (const bookId of bookIds) {
    const status = knownOwnership.get(bookId);
    if (status === undefined) return null;
    statuses.push(status);
  }
  return statuses;
}

function PendingDeleteDialog({
  onClose,
  onConfirm,
  target,
}: {
  onClose: () => void;
  onConfirm: () => Promise<void>;
  target: BookActionTarget;
}) {
  const t = useTranslations("books.library.bulk");
  const tConfirm = useTranslations("books.deleteConfirm");
  const [isDeleting, setIsDeleting] = useState(false);

  const description =
    target.kind === "single"
      ? tConfirm("description", { title: target.title })
      : t("deleteDescription", { count: target.bookIds.length });

  return (
    <DeleteBookDialog
      cancelLabel={tConfirm("cancel")}
      confirmLabel={tConfirm("confirm")}
      deletingLabel={tConfirm("deleting")}
      description={description}
      isDeleting={isDeleting}
      onConfirm={() => {
        setIsDeleting(true);
        void onConfirm()
          .then(() => onClose())
          .catch(() => {})
          .finally(() => setIsDeleting(false));
      }}
      onOpenChange={(open) => {
        if (!open && !isDeleting) onClose();
      }}
      open
      title={target.kind === "single" ? tConfirm("title") : t("deleteTitle")}
    />
  );
}

function PendingQueueRemovalDialog({
  onClose,
  onConfirm,
}: {
  onClose: () => void;
  onConfirm: () => Promise<boolean>;
}) {
  const removing = useRef(false);
  const [isRemoving, setIsRemoving] = useState(false);

  return (
    <QueueRemovalConfirmDialog
      isPending={isRemoving}
      onCancel={() => {
        if (!removing.current) onClose();
      }}
      onConfirm={() => {
        if (removing.current) return;
        removing.current = true;
        setIsRemoving(true);
        void onConfirm()
          .then((removed) => {
            if (removed) onClose();
          })
          .finally(() => {
            removing.current = false;
            setIsRemoving(false);
          });
      }}
      open
    />
  );
}
