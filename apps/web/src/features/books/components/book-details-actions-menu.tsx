"use client";

import type { BookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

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
import { cn } from "@/lib/utils";

import type { DeletedBookReceipt } from "../model/book-delete";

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
  const router = useRouter();

  const removeFromQueue = useRemoveFromQueueWithUndo();
  const queue = { queued: book.isInReadingQueue, status: book.readingStatus };
  const isBusy = removeFromQueue.isPending;
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const shownBookIdRef = useRef<Nullable<string>>(null);
  const leavingRef = useRef(false);

  const [statusOpen, setStatusOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [addQueueOpen, setAddQueueOpen] = useState(false);

  useEffect(() => {
    shownBookIdRef.current = book.id;
    return () => {
      shownBookIdRef.current = null;
    };
  }, [book.id]);

  function returnFocusToMenuTrigger(event: Event) {
    event.preventDefault();
    const trigger = menuTriggerRef.current;
    if (leavingRef.current || trigger === null || !trigger.isConnected) return;
    trigger.focus({ preventScroll: true });
  }

  function leaveDeletedBook({ bookId }: DeletedBookReceipt) {
    if (shownBookIdRef.current !== bookId) return;
    leavingRef.current = true;
    libraryArrival.requestHeadingFocus();
    router.replace("/my-library");
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-busy={isBusy || undefined}
            aria-label={t("menu")}
            className={cn("max-sm:touch-target", className)}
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
        book={{ id: book.id, inReadingQueue: book.isInReadingQueue, title: book.title }}
        onCloseAutoFocus={returnFocusToMenuTrigger}
        onDeleted={leaveDeletedBook}
        onOpenChange={setDeleteOpen}
        open={deleteOpen}
      />
    </>
  );
}
