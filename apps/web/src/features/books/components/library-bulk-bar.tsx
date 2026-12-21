"use client";

import type { Nullable } from "@app/shared";
import type { KeyboardEvent, PointerEvent } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";
import { keepToastsAbove } from "@/lib/toast-clearance";

type OpenFromBar = (opener: Nullable<HTMLElement>) => void;

const BULK_BAR_CONTROL = {
  busy: "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
  menuOpeningKeys: new Set([" ", "ArrowDown", "Enter"]),
} as const;

type LibraryBulkBarProps = {
  busy: boolean;
  count: number;
  disabled: boolean;
  onAddFavorite: () => void;
  onAddTags: OpenFromBar;
  onAddToList: OpenFromBar;
  onAddToQueue: OpenFromBar;
  onChangeOwnership: OpenFromBar;
  onChangeReadingStatus: OpenFromBar;
  onClear: () => void;
  onDelete: OpenFromBar;
  onRemovedWhileFocused: () => void;
  onRemoveFavorite: () => void;
};

export function LibraryBulkBar({
  busy,
  count,
  disabled,
  onAddFavorite,
  onAddTags,
  onAddToList,
  onAddToQueue,
  onChangeOwnership,
  onChangeReadingStatus,
  onClear,
  onDelete,
  onRemovedWhileFocused,
  onRemoveFavorite,
}: LibraryBulkBarProps) {
  const t = useTranslations("books.library.bulk");
  const regionRef = useRefocusWhenRemoved<HTMLDivElement>(onRemovedWhileFocused);
  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const dialogAfterMenuRef = useRef<Nullable<OpenFromBar>>(null);

  function openDialogOnceMenuCloses(open: OpenFromBar) {
    dialogAfterMenuRef.current = open;
  }

  function keepMenuClosedOnPointerWhileBusy(event: PointerEvent<HTMLButtonElement>) {
    if (busy) event.preventDefault();
  }

  function keepMenuClosedOnKeyWhileBusy(event: KeyboardEvent<HTMLButtonElement>) {
    if (busy && BULK_BAR_CONTROL.menuOpeningKeys.has(event.key)) event.preventDefault();
  }

  function openDialogInsteadOfTriggerFocus(event: Event) {
    const open = dialogAfterMenuRef.current;
    if (open === null) return;
    dialogAfterMenuRef.current = null;
    event.preventDefault();
    open(moreTriggerRef.current);
  }

  return (
    <div
      className="sticky inset-x-0 bottom-3 z-30 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:slide-in-from-bottom-3"
      ref={keepToastsAbove}
    >
      <div
        aria-label={t("regionLabel")}
        className="flex flex-col gap-3 rounded-xl border border-border bg-card/95 p-3 shadow-pop backdrop-blur-sm supports-[backdrop-filter]:bg-card/80 sm:flex-row sm:items-center sm:justify-between"
        ref={regionRef}
        role="region"
      >
        <div className="flex items-center justify-between gap-2 sm:justify-start">
          <span className="text-sm font-medium text-ink">{t("selected", { count })}</span>
          <Button
            className="text-muted-foreground hover:text-foreground sm:hidden"
            onClick={onClear}
            size="icon-sm"
            variant="ghost"
          >
            <UiIcon name="x" size={16} />
            <span className="sr-only">{t("clear")}</span>
          </Button>
        </div>

        <div className="-mx-1 flex flex-wrap items-center gap-1.5 px-1 sm:flex-nowrap">
          <Button
            aria-disabled={busy || undefined}
            className={BULK_BAR_CONTROL.busy}
            disabled={disabled}
            onClick={(event) => onAddToList(event.currentTarget)}
            size="sm"
            variant="secondary"
          >
            <UiIcon name="list" size={16} />
            {t("addToList")}
          </Button>
          <Button
            aria-disabled={busy || undefined}
            className={BULK_BAR_CONTROL.busy}
            disabled={disabled}
            onClick={(event) => onAddToQueue(event.currentTarget)}
            size="sm"
            variant="secondary"
          >
            <UiIcon name="bookmark" size={16} />
            {t("addToQueue")}
          </Button>
          <Button
            aria-disabled={busy || undefined}
            className={BULK_BAR_CONTROL.busy}
            disabled={disabled}
            onClick={(event) => onChangeReadingStatus(event.currentTarget)}
            size="sm"
            variant="secondary"
          >
            <UiIcon name="swap" size={16} />
            {t("changeReadingStatus")}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger
              asChild
              disabled={disabled}
              onKeyDown={keepMenuClosedOnKeyWhileBusy}
              onPointerDown={keepMenuClosedOnPointerWhileBusy}
            >
              <Button
                aria-disabled={busy || undefined}
                className={BULK_BAR_CONTROL.busy}
                ref={moreTriggerRef}
                size="sm"
                variant="secondary"
              >
                <UiIcon name="more" size={16} />
                {t("more")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-56"
              onCloseAutoFocus={openDialogInsteadOfTriggerFocus}
            >
              <DropdownMenuItem onSelect={() => openDialogOnceMenuCloses(onChangeOwnership)}>
                <UiIcon name="package" size={16} />
                {t("changeOwnership")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openDialogOnceMenuCloses(onAddTags)}>
                <UiIcon name="tag" size={16} />
                {t("addTags")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onAddFavorite}>
                <UiIcon name="heart-fill" size={16} />
                {t("addFavorite")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onRemoveFavorite}>
                <UiIcon name="heart" size={16} />
                {t("removeFavorite")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            aria-disabled={busy || undefined}
            className={BULK_BAR_CONTROL.busy}
            disabled={disabled}
            onClick={(event) => onDelete(event.currentTarget)}
            size="sm"
            variant="destructive"
          >
            <UiIcon name="trash" size={16} />
            {t("delete")}
          </Button>

          <Button
            className="hidden text-muted-foreground hover:text-foreground sm:inline-flex"
            onClick={onClear}
            size="sm"
            variant="ghost"
          >
            {t("clear")}
          </Button>
        </div>
      </div>
    </div>
  );
}
