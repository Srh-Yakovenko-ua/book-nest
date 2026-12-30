"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Spinner } from "@/components/spinner";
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

import type {
  BookDialogRequest,
  LibraryActions,
  PendingBookAction,
  SingleTarget,
} from "../model/book-card-actions";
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
  onOpenDialog: (request: BookDialogRequest) => void;
};

const MOBILE_COMPACT = {
  button: "max-sm:size-6",
  favoriteHitArea:
    "max-sm:relative max-sm:before:absolute max-sm:before:-top-2 max-sm:before:right-0 max-sm:before:-bottom-3.5 max-sm:before:-left-5.5",
  group: "max-sm:gap-3.5",
  icon: "max-sm:size-4",
  menuHitArea:
    "max-sm:relative max-sm:before:absolute max-sm:before:-top-2 max-sm:before:-right-2 max-sm:before:-bottom-3.5 max-sm:before:-left-3.5",
} as const;

export function BookCardActions({ actions, book, compact, onOpenDialog }: BookCardActionsProps) {
  const t = useTranslations("books.library");
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  const target: SingleTarget = {
    bookId: book.id,
    kind: "single",
    origin: { kind: "catalog" },
    title: book.title,
  };
  const favoriteLabel = book.isFavorite ? t("actions.unfavorite") : t("actions.favorite");
  const mobile = compact === true ? MOBILE_COMPACT : null;
  const queue = { queued: book.isInReadingQueue === true, status: book.readingStatus };
  const isPending = actions.isBookPending(book.id);

  function toggleFavorite() {
    if (isPending) return;
    actions.onToggleFavorite({ id: book.id, isFavorite: !book.isFavorite });
  }

  function openDialog(action: PendingBookAction) {
    onOpenDialog({ action, opener: menuTriggerRef.current });
  }

  function openReading(intent: ReadingIntent) {
    openDialog({ intent, target, type: "reading" });
  }

  function removeFromQueue() {
    const settingsLoss = book.queueSettingsLoss ?? [];
    if (settingsLoss.length > 0) {
      openDialog({ settingsLoss, target, type: "queueRemoval" });
      return;
    }
    void actions.onRemoveFromQueue({ bookId: book.id, settingsLoss });
  }

  return (
    <div className={cn("flex items-center gap-0.5", mobile?.group)}>
      <TooltipHint label={favoriteLabel}>
        <Button
          aria-busy={isPending || undefined}
          aria-disabled={isPending || undefined}
          aria-label={t("actions.favoriteName", { title: book.title })}
          aria-pressed={book.isFavorite}
          className={cn(
            "size-8 rounded-lg border backdrop-blur-md transition-all duration-[180ms] ease-out aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
            mobile?.button,
            mobile?.favoriteHitArea,
            book.isFavorite
              ? "border-brand bg-brand text-white shadow-btn hover:border-primary-hover hover:bg-primary-hover hover:text-white dark:hover:bg-primary-hover [&_svg]:animate-[heart-pop_320ms_ease]"
              : "border-[color:var(--book-overlay-pill-border)] bg-[var(--book-overlay-pill-surface)] text-[color:var(--book-overlay-pill-foreground)] shadow-[var(--book-overlay-pill-shadow)] hover:border-brand hover:text-brand",
          )}
          onClick={toggleFavorite}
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
            aria-busy={isPending || undefined}
            aria-label={t("menu")}
            className={cn(
              "size-8 rounded-lg border border-[color:var(--book-overlay-pill-border)] bg-[var(--book-overlay-pill-surface)] text-[color:var(--book-overlay-pill-foreground)] shadow-[var(--book-overlay-pill-shadow)] backdrop-blur-md transition-all duration-[180ms] ease-out hover:border-brand hover:text-brand",
              mobile?.button,
              mobile?.menuHitArea,
            )}
            ref={menuTriggerRef}
            size="icon-sm"
            variant="ghost"
          >
            {isPending ? (
              <Spinner className={mobile?.icon} />
            ) : (
              <UiIcon className={mobile?.icon} name="more" size={18} />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => actions.onEdit(book.id)}>
            <UiIcon name="edit" size={16} />
            {t("actions.edit")}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <ReadingIntentMenuItem
            disabled={isPending}
            intent={primaryReadingIntent(book.readingStatus)}
            onOpen={openReading}
          />
          {canMarkFinished(book.readingStatus) ? (
            <ReadingIntentMenuItem disabled={isPending} intent="finish" onOpen={openReading} />
          ) : null}
          <ReadingIntentMenuItem disabled={isPending} intent="editStatus" onOpen={openReading} />

          <DropdownMenuItem
            disabled={isPending}
            onSelect={() => openDialog({ target, type: "ownership" })}
          >
            <UiIcon name="package" size={16} />
            {t("actions.changeOwnership")}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          {canAddToQueue(queue) ? (
            <DropdownMenuItem
              disabled={isPending}
              onSelect={() => openDialog({ target, type: "queue" })}
            >
              <UiIcon name="bookmark" size={16} />
              {t("actions.addToQueue")}
            </DropdownMenuItem>
          ) : null}

          {canRemoveFromQueue(queue) ? (
            <DropdownMenuItem disabled={isPending} onSelect={removeFromQueue}>
              <UiIcon name="x-circle" size={16} />
              {t("actions.removeFromQueue")}
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuItem
            disabled={isPending}
            onSelect={() => openDialog({ target, type: "list" })}
          >
            <UiIcon name="list" size={16} />
            {t("actions.addToList")}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            disabled={isPending}
            onSelect={() => openDialog({ target, type: "delete" })}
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
