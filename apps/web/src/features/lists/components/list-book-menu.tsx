"use client";

import type { ListBookView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  BookListMembershipDialog,
  canAddToQueue,
  primaryReadingIntent,
  READING_INTENT_PRESENTATION,
  SingleBookQueueDialog,
  SingleBookReadingDialog,
} from "@/features/books";
import { Link } from "@/i18n/navigation";

import type { ListBookReorder } from "../model/list-reorder";

type ListBookDialog = "closed" | "lists" | "queue" | "reading";

export const LIST_BOOK_ACTIONS_SELECTOR = "[data-list-book-actions]";

type ListBookMenuProps = {
  book: ListBookView;
  disabled: boolean;
  listId: string;
  onMove: (direction: "down" | "up") => void;
  onRemove: () => void;
  reorder: ListBookReorder;
};

export function ListBookMenu({
  book,
  disabled,
  listId,
  onMove,
  onRemove,
  reorder,
}: ListBookMenuProps) {
  const t = useTranslations("lists.details.book");
  const tIntents = useTranslations("books.details.reading.intents");
  const [dialog, setDialog] = useState<ListBookDialog>("closed");
  const [menuOpen, setMenuOpen] = useState(false);

  const readingIntent = primaryReadingIntent(book.readingStatus);
  const readingPresentation = READING_INTENT_PRESENTATION[readingIntent];
  const closeDialog = () => setDialog("closed");

  return (
    <>
      <DropdownMenu onOpenChange={(next) => setMenuOpen(next && !disabled)} open={menuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            aria-disabled={disabled || undefined}
            aria-label={t("actions", { title: book.title })}
            className="size-8 rounded-lg border-[1.5px] border-border bg-card text-muted-foreground transition-all duration-[180ms] ease-out hover:border-brand hover:bg-accent hover:text-brand aria-disabled:cursor-not-allowed aria-disabled:opacity-50 max-sm:touch-target dark:hover:bg-accent"
            data-list-book-actions=""
            size="icon-sm"
            variant="ghost"
          >
            <UiIcon name="more" size={18} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuItem onSelect={() => setDialog("reading")}>
            <UiIcon name={readingPresentation.icon} size={16} />
            {tIntents(readingPresentation.labelKey)}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          {book.isInReadingQueue ? (
            <DropdownMenuItem asChild>
              <Link href="/reading-queue">
                <UiIcon name="bookmark" size={16} />
                {t("goToQueue")}
              </Link>
            </DropdownMenuItem>
          ) : canAddToQueue({ queued: book.isInReadingQueue, status: book.readingStatus }) ? (
            <DropdownMenuItem onSelect={() => setDialog("queue")}>
              <UiIcon name="bookmark" size={16} />
              {t("addToQueue")}
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuItem onSelect={() => setDialog("lists")}>
            <UiIcon name="list" size={16} />
            {t("addToOtherList")}
          </DropdownMenuItem>

          {reorder.kind === "hidden" ? null : (
            <>
              <DropdownMenuSeparator />
              <ListBookMoveItem
                direction="up"
                disabledReason={reorder.kind === "movable" && !reorder.canMoveUp ? "first" : null}
                isLocked={reorder.kind === "locked"}
                onMove={onMove}
              />
              <ListBookMoveItem
                direction="down"
                disabledReason={reorder.kind === "movable" && !reorder.canMoveDown ? "last" : null}
                isLocked={reorder.kind === "locked"}
                onMove={onMove}
              />
            </>
          )}

          <DropdownMenuSeparator />

          <DropdownMenuItem onSelect={onRemove} variant="destructive">
            <UiIcon name="x-circle" size={16} />
            {t("remove")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {dialog === "reading" ? (
        <SingleBookReadingDialog
          bookId={book.id}
          intent={readingIntent}
          onClose={closeDialog}
          title={book.title}
        />
      ) : null}

      {dialog === "queue" ? (
        <SingleBookQueueDialog bookId={book.id} onClose={closeDialog} title={book.title} />
      ) : null}

      <BookListMembershipDialog
        bookId={book.id}
        excludeListId={listId}
        onOpenChange={(open) => setDialog(open ? "lists" : "closed")}
        open={dialog === "lists"}
      />
    </>
  );
}

function ListBookMoveItem({
  direction,
  disabledReason,
  isLocked,
  onMove,
}: {
  direction: "down" | "up";
  disabledReason: Nullable<"first" | "last">;
  isLocked: boolean;
  onMove: (direction: "down" | "up") => void;
}) {
  const t = useTranslations("lists.details.book");

  return (
    <DropdownMenuItem
      disabled={isLocked || disabledReason !== null}
      onSelect={() => onMove(direction)}
    >
      <UiIcon name={direction === "up" ? "arrow-up" : "arrow-down"} size={16} />
      <span className="flex flex-col">
        {direction === "up" ? t("moveUp") : t("moveDown")}
        {disabledReason === null ? null : (
          <span className="text-xs text-muted-foreground">
            {disabledReason === "first" ? t("firstItem") : t("lastItem")}
          </span>
        )}
      </span>
    </DropdownMenuItem>
  );
}
