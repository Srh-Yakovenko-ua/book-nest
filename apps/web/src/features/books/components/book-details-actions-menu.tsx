"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, useRouter } from "@/i18n/navigation";

import { useDeleteBook } from "../api/use-book-actions";
import { canAddToQueue, canRemoveFromQueue } from "../model/book-reading-action";
import { libraryArrival } from "../model/library-arrival";
import { useRemoveFromQueueWithUndo } from "../model/use-remove-from-queue-with-undo";
import { AddToQueueDialog } from "./add-to-queue-dialog";
import { BookListMembershipDialog } from "./book-list-membership-dialog";
import { ChangeReadingStatusDialog } from "./change-reading-status-dialog";
import { DeleteBookDialog } from "./delete-book-dialog";
import { QueueRemovalConfirmDialog } from "./queue-removal-confirm-dialog";
import { ReadingIntentMenuItem } from "./reading-intent-menu-item";

type BookDetailsActionsMenuProps = {
  book: BookView;
  className?: string;
};

export function BookDetailsActionsMenu({ book, className }: BookDetailsActionsMenuProps) {
  const t = useTranslations("books.details.actions");
  const tDetails = useTranslations("books.details");
  const tConfirm = useTranslations("books.deleteConfirm");
  const router = useRouter();

  const deleteBook = useDeleteBook();
  const removeFromQueue = useRemoveFromQueueWithUndo();
  const queue = { queued: book.isInReadingQueue, status: book.readingStatus };
  const isBusy = removeFromQueue.isPending || deleteBook.isPending;
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  const [statusOpen, setStatusOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [addQueueOpen, setAddQueueOpen] = useState(false);

  function returnFocusToMenuTrigger(event: Event) {
    event.preventDefault();
    const trigger = menuTriggerRef.current;
    if (deleteBook.isSuccess || trigger === null || !trigger.isConnected) return;
    trigger.focus({ preventScroll: true });
  }

  function onConfirmDelete() {
    deleteBook.mutate(book.id, {
      onError: () => toast.error(t("toast.error")),
      onSuccess: () => {
        toast.success(t("toast.deleted"));
        setDeleteOpen(false);
        libraryArrival.requestHeadingFocus();
        router.replace("/my-library");
      },
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-busy={isBusy || undefined}
            aria-label={t("menu")}
            className={className}
            ref={menuTriggerRef}
            size="icon"
            variant="outline"
          >
            {isBusy ? <Spinner /> : <UiIcon name="more" size={18} />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem asChild>
            <Link href={`/books/${book.id}/edit`}>
              <UiIcon name="edit" size={16} />
              {tDetails("edit")}
            </Link>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <ReadingIntentMenuItem
            disabled={isBusy}
            intent="editStatus"
            onOpen={() => setStatusOpen(true)}
          />

          <DropdownMenuSeparator />

          {canAddToQueue(queue) ? (
            <DropdownMenuItem disabled={isBusy} onSelect={() => setAddQueueOpen(true)}>
              <UiIcon name="bookmark" size={16} />
              {t("addToQueue")}
            </DropdownMenuItem>
          ) : null}

          {canRemoveFromQueue(queue) ? (
            <DropdownMenuItem disabled={isBusy} onSelect={() => removeFromQueue.request({ book })}>
              <UiIcon name="x-circle" size={16} />
              {t("removeFromQueue")}
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuItem onSelect={() => setListOpen(true)}>
            <UiIcon name="list" size={16} />
            {t("addToList")}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem onSelect={() => setDeleteOpen(true)} variant="destructive">
            <UiIcon name="trash" size={16} />
            {t("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ChangeReadingStatusDialog
        book={book}
        onCloseAutoFocus={returnFocusToMenuTrigger}
        onOpenChange={setStatusOpen}
        open={statusOpen}
      />
      <AddToQueueDialog
        book={book}
        context="detail"
        onCloseAutoFocus={returnFocusToMenuTrigger}
        onOpenChange={setAddQueueOpen}
        open={addQueueOpen}
      />
      <QueueRemovalConfirmDialog
        {...removeFromQueue.confirmDialog}
        onCloseAutoFocus={returnFocusToMenuTrigger}
      />
      <BookListMembershipDialog
        bookId={book.id}
        onCloseAutoFocus={returnFocusToMenuTrigger}
        onOpenChange={setListOpen}
        open={listOpen}
      />
      <DeleteBookDialog
        cancelLabel={tConfirm("cancel")}
        confirmLabel={tConfirm("confirm")}
        deletingLabel={tConfirm("deleting")}
        description={tConfirm("description", { title: book.title })}
        isDeleting={deleteBook.isPending}
        onCloseAutoFocus={returnFocusToMenuTrigger}
        onConfirm={onConfirmDelete}
        onOpenChange={(open) => {
          if (!open && !deleteBook.isPending) setDeleteOpen(false);
        }}
        open={deleteOpen}
        title={tConfirm("title")}
      />
    </>
  );
}
