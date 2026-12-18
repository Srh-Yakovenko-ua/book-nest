"use client";

import type { Nullable, QuoteView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { copyText } from "@/lib/copy-text";
import { cn } from "@/lib/utils";

import { useDeleteQuote, useUpdateQuote } from "../../api/use-quote-mutations";
import { DeleteQuoteDialog } from "../delete-quote-dialog";
import { QuoteDialog } from "../quote-dialog";

const QUOTE_CARD_FOCUS_TARGET = "a[href]:not([tabindex='-1']), button:not([tabindex='-1'])";

type QuoteActionsProps = {
  className?: string;
  isTextHidden: boolean;
  quote: QuoteView;
};

export function QuoteActions({ className, isTextHidden, quote }: QuoteActionsProps) {
  const tActions = useTranslations("quotes.actions");
  const tCopy = useTranslations("quotes.copy");
  const tDelete = useTranslations("quotes.delete");
  const tFavorite = useTranslations("quotes.favorite");

  const [isEditOpen, setEditOpen] = useState(false);
  const [isDeleteOpen, setDeleteOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const isDeleteSubmittingRef = useRef(false);
  const deletedFocusTargetRef = useRef<Nullable<Element>>(null);
  const hiddenReasonId = useId();
  const updateQuote = useUpdateQuote();
  const deleteQuote = useDeleteQuote();

  const favoriteLabel = quote.isFavorite ? tFavorite("remove") : tFavorite("add");

  function toggleFavorite() {
    updateQuote.mutate(
      { bookId: quote.bookId, input: { isFavorite: !quote.isFavorite }, quoteId: quote.id },
      {
        onError: () => toast.error(tFavorite("error")),
        onSuccess: (updated) =>
          toast.success(updated.isFavorite ? tFavorite("added") : tFavorite("removed")),
      },
    );
  }

  async function copyQuote() {
    const copied = await copyText(quote.text);
    if (copied) {
      toast.success(tCopy("success"));
      return;
    }
    toast.error(tCopy("error"));
  }

  function removeQuote() {
    if (isDeleteSubmittingRef.current) return;
    isDeleteSubmittingRef.current = true;
    deletedFocusTargetRef.current =
      neighbourQuoteControl(menuTriggerRef.current) ??
      quoteCollectionFocusAnchor(menuTriggerRef.current);
    deleteQuote.mutate(
      { bookId: quote.bookId, quoteId: quote.id },
      {
        onError: () => {
          deletedFocusTargetRef.current = null;
          isDeleteSubmittingRef.current = false;
          toast.error(tDelete("error"));
        },
        onSuccess: () => {
          setDeleteOpen(false);
          toast.success(tDelete("success"));
        },
      },
    );
  }

  function returnFocusToMenuTrigger(event: Event) {
    const menuTrigger = menuTriggerRef.current;
    if (!menuTrigger?.isConnected) return;
    event.preventDefault();
    menuTrigger.focus();
  }

  function returnFocusAfterDeleteDialog(event: Event) {
    if (!isDeleteSubmittingRef.current) {
      returnFocusToMenuTrigger(event);
      return;
    }
    const neighbour = deletedFocusTargetRef.current;
    if (!(neighbour instanceof HTMLElement) || !neighbour.isConnected) return;
    event.preventDefault();
    neighbour.focus();
  }

  return (
    <div className={cn("flex shrink-0 items-center gap-0.5", className)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label={favoriteLabel}
            aria-pressed={quote.isFavorite}
            disabled={updateQuote.isPending}
            onClick={toggleFavorite}
            size="icon-sm"
            variant="ghost"
          >
            <UiIcon
              className={quote.isFavorite ? "text-favorite" : "text-muted-foreground"}
              name={quote.isFavorite ? "heart-fill" : "heart"}
              size={16}
            />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{favoriteLabel}</TooltipContent>
      </Tooltip>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-describedby={isTextHidden ? hiddenReasonId : undefined}
            aria-label={tActions("menuLabel")}
            ref={menuTriggerRef}
            size="icon-sm"
            variant="ghost"
          >
            <UiIcon className="text-muted-foreground" name="more" size={16} />
          </Button>
        </DropdownMenuTrigger>
        {isTextHidden ? (
          <span className="sr-only" id={hiddenReasonId}>
            {tActions("hiddenTextReason")}
          </span>
        ) : null}
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={isTextHidden} onSelect={() => setEditOpen(true)}>
            <UiIcon name="edit" size={14} />
            <QuoteMenuLabel isTextHidden={isTextHidden}>{tActions("edit")}</QuoteMenuLabel>
          </DropdownMenuItem>
          <DropdownMenuItem disabled={isTextHidden} onSelect={() => void copyQuote()}>
            <UiIcon name="copy" size={14} />
            <QuoteMenuLabel isTextHidden={isTextHidden}>{tActions("copy")}</QuoteMenuLabel>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setDeleteOpen(true)} variant="destructive">
            <UiIcon name="trash" size={14} />
            {tActions("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <QuoteDialog
        book={{
          authorName: quote.book.firstAuthorName,
          cover: quote.book.cover,
          id: quote.book.id,
          title: quote.book.title,
        }}
        mode="edit"
        onCloseAutoFocus={returnFocusToMenuTrigger}
        onOpenChange={setEditOpen}
        open={isEditOpen}
        quote={quote}
      />

      <DeleteQuoteDialog
        isPending={deleteQuote.isPending}
        onCloseAutoFocus={returnFocusAfterDeleteDialog}
        onConfirm={removeQuote}
        onOpenChange={setDeleteOpen}
        open={isDeleteOpen}
      />
    </div>
  );
}

function neighbourQuoteControl(menuTrigger: Nullable<HTMLElement>): Nullable<Element> {
  const item = menuTrigger?.closest("li");
  const neighbour = item?.nextElementSibling ?? item?.previousElementSibling ?? null;
  return neighbour?.querySelector(QUOTE_CARD_FOCUS_TARGET) ?? null;
}

function quoteCollectionFocusAnchor(menuTrigger: Nullable<HTMLElement>): Nullable<HTMLElement> {
  const section = menuTrigger?.closest("section") ?? null;
  if (section === null) return null;
  if (section.hasAttribute("tabindex")) return section;
  const headingId = section.getAttribute("aria-labelledby");
  const heading = headingId === null ? null : document.getElementById(headingId);
  return heading !== null && heading.hasAttribute("tabindex") ? heading : null;
}

function QuoteMenuLabel({ children, isTextHidden }: { children: string; isTextHidden: boolean }) {
  const t = useTranslations("quotes.actions");

  return (
    <span className="flex flex-col">
      {children}
      {isTextHidden ? (
        <span className="text-xs text-muted-foreground">{t("hiddenTextReason")}</span>
      ) : null}
    </span>
  );
}
