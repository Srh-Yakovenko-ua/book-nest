"use client";

import type { Nullable } from "@app/shared";

import { useRef, useState } from "react";

import { assertNever } from "@/lib/assert-never";

import type { LibraryActions, PendingBookAction } from "../model/book-card-actions";
import type { KnownBook } from "../model/known-book";
import type { QueueSetting } from "../model/queue-priority";

import { BookListMembershipDialog } from "./book-list-membership-dialog";
import { BookOwnershipChooser } from "./book-ownership-chooser";
import { DeleteBookDialog } from "./delete-book-dialog";
import { QueueRemovalConfirmDialog } from "./queue-removal-confirm-dialog";
import { SingleBookQueueDialog, SingleBookReadingDialog } from "./single-book-action-dialogs";

type BookActionDialogsProps = {
  actions: LibraryActions;
  knownBooks: ReadonlyMap<string, Pick<KnownBook, "isInReadingQueue">>;
  onClose: () => void;
  pending: Nullable<PendingBookAction>;
};

export function BookActionDialogs({
  actions,
  knownBooks,
  onClose,
  pending,
}: BookActionDialogsProps) {
  if (pending === null) return null;

  const { target } = pending;

  function closeOnDismiss(open: boolean) {
    if (!open) onClose();
  }

  switch (pending.type) {
    case "delete":
      return (
        <DeleteBookDialog
          book={{
            id: target.bookId,
            inReadingQueue: knownBooks.get(target.bookId)?.isInReadingQueue === true,
            title: target.title,
          }}
          onDeleted={onClose}
          onOpenChange={closeOnDismiss}
          open
        />
      );
    case "list":
      return <BookListMembershipDialog bookId={target.bookId} onOpenChange={closeOnDismiss} open />;
    case "ownership":
      return <BookOwnershipChooser onClose={onClose} target={target} />;
    case "queue":
      return (
        <SingleBookQueueDialog
          bookId={pending.target.bookId}
          onClose={onClose}
          title={pending.target.title}
        />
      );
    case "queueRemoval": {
      const { settingsLoss } = pending;
      const { bookId } = pending.target;
      return (
        <PendingQueueRemovalDialog
          loss={settingsLoss}
          onClose={onClose}
          onConfirm={() => actions.onRemoveFromQueue({ bookId, settingsLoss })}
        />
      );
    }
    case "reading":
      return (
        <SingleBookReadingDialog
          bookId={target.bookId}
          intent={pending.intent}
          onClose={onClose}
          title={target.title}
        />
      );
    default:
      return assertNever(pending);
  }
}

function PendingQueueRemovalDialog({
  loss,
  onClose,
  onConfirm,
}: {
  loss: readonly QueueSetting[];
  onClose: () => void;
  onConfirm: () => Promise<boolean>;
}) {
  const removing = useRef(false);
  const [isRemoving, setIsRemoving] = useState(false);

  return (
    <QueueRemovalConfirmDialog
      isPending={isRemoving}
      loss={loss}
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
