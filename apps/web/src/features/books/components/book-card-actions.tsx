"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TooltipHint } from "@/components/tooltip-hint";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import type { LibraryActions, PendingBookAction, SingleTarget } from "../model/book-card-actions";
import type { ReadingIntent } from "../model/book-reading-action";
import type { LibraryBook } from "../model/library-book";

import {
  canAddToQueue,
  canMarkFinished,
  canRemoveFromQueue,
  primaryReadingIntent,
} from "../model/book-reading-action";
import { ReadingIntentMenuItem } from "./reading-intent-menu-item";

type BookCardActionsProps = {
  actions: LibraryActions;
  book: LibraryBook;
  compact?: boolean;
  onOpenDialog: (action: PendingBookAction) => void;
};

const MOBILE_COMPACT = {
  button: "max-sm:size-6",
  icon: "max-sm:size-4",
} as const;

export function BookCardActions({ actions, book, compact, onOpenDialog }: BookCardActionsProps) {
  const t = useTranslations("books.library");

  const target: SingleTarget = {
    bookId: book.id,
    kind: "single",
    origin: { kind: "catalog" },
    title: book.title,
  };
  const favoriteLabel = book.isFavorite ? t("actions.unfavorite") : t("actions.favorite");
  const mobile = compact === true ? MOBILE_COMPACT : null;
  const queue = { queued: book.isInReadingQueue === true, status: book.readingStatus };

  function openReading(intent: ReadingIntent) {
    onOpenDialog({ intent, target, type: "reading" });
  }

  function removeFromQueue() {
    if (book.hasQueueSettings === true) {
      onOpenDialog({ target, type: "queueRemoval" });
      return;
    }
    void actions.onRemoveFromQueue(book.id);
  }

  return (
    <div className="flex items-center gap-0.5">
      <TooltipHint label={favoriteLabel}>
        <Button
          aria-label={favoriteLabel}
          aria-pressed={book.isFavorite}
          className={cn(
            "size-8 rounded-lg border backdrop-blur-md transition-all duration-[180ms] ease-out",
            mobile?.button,
            book.isFavorite
              ? "border-brand bg-brand text-white shadow-btn hover:border-primary-hover hover:bg-primary-hover hover:text-white dark:hover:bg-primary-hover [&_svg]:animate-[heart-pop_320ms_ease]"
              : "border-[color:var(--book-overlay-pill-border)] bg-[var(--book-overlay-pill-surface)] text-[color:var(--book-overlay-pill-foreground)] shadow-[var(--book-overlay-pill-shadow)] hover:border-brand hover:text-brand",
          )}
          onClick={() => actions.onToggleFavorite({ id: book.id, isFavorite: !book.isFavorite })}
          size="icon-sm"
          variant="ghost"
        >
          <UiIcon
            className={mobile?.icon}
            name={book.isFavorite ? "heart-fill" : "heart"}
            size={18}
          />
        </Button>
      </TooltipHint>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={t("menu")}
            className={cn(
              "size-8 rounded-lg border border-[color:var(--book-overlay-pill-border)] bg-[var(--book-overlay-pill-surface)] text-[color:var(--book-overlay-pill-foreground)] shadow-[var(--book-overlay-pill-shadow)] backdrop-blur-md transition-all duration-[180ms] ease-out hover:border-brand hover:text-brand",
              mobile?.button,
            )}
            size="icon-sm"
            variant="ghost"
          >
            <UiIcon className={mobile?.icon} name="more" size={18} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => actions.onEdit(book.id)}>
            <UiIcon name="edit" size={16} />
            {t("actions.edit")}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <ReadingIntentMenuItem
            intent={primaryReadingIntent(book.readingStatus)}
            onOpen={openReading}
          />
          {canMarkFinished(book.readingStatus) ? (
            <ReadingIntentMenuItem intent="finish" onOpen={openReading} />
          ) : null}
          <ReadingIntentMenuItem intent="editStatus" onOpen={openReading} />

          <DropdownMenuItem onSelect={() => onOpenDialog({ target, type: "ownership" })}>
            <UiIcon name="package" size={16} />
            {t("actions.changeOwnership")}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          {canAddToQueue(queue) ? (
            <DropdownMenuItem onSelect={() => onOpenDialog({ target, type: "queue" })}>
              <UiIcon name="bookmark" size={16} />
              {t("actions.addToQueue")}
            </DropdownMenuItem>
          ) : null}

          {canRemoveFromQueue(queue) ? (
            <DropdownMenuItem onSelect={removeFromQueue}>
              <UiIcon name="x-circle" size={16} />
              {t("actions.removeFromQueue")}
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuItem onSelect={() => onOpenDialog({ target, type: "list" })}>
            <UiIcon name="list" size={16} />
            {t("actions.addToList")}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onSelect={() => onOpenDialog({ target, type: "delete" })}
            variant="destructive"
          >
            <UiIcon name="trash" size={16} />
            {t("actions.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
