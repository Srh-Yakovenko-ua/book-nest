"use client";

import type { Nullable, QuoteView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";

import { UiIcon } from "@/components/icons";
import { SpoilerEditBoundaryDialog } from "@/components/spoiler-edit-boundary-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { classifyMutationError } from "@/lib/api-errors";
import { copyText } from "@/lib/copy-text";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  linkSavedToast,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";
import { cn } from "@/lib/utils";

import { useDeleteQuote, useUpdateQuote } from "../../api/use-quote-mutations";
import { useQuoteDeletionFeedback } from "../../model/use-quote-deletion-feedback";
import { DeleteQuoteDialog } from "../delete-quote-dialog";
import { QuoteDialog } from "../quote-dialog";

const QUOTE_CARD_FOCUS_TARGET = "a[href]:not([tabindex='-1']), button:not([tabindex='-1'])";

type QuoteActionsProps = {
  className?: string;
  quote: QuoteView;
};

export function QuoteActions({ className, quote }: QuoteActionsProps) {
  const tActions = useTranslations("quotes.actions");
  const tCopy = useTranslations("quotes.copy");
  const tDelete = useTranslations("quotes.delete");
  const tFavorite = useTranslations("quotes.favorite");
  const tCommon = useTranslations("common");

  const [isEditOpen, setEditOpen] = useState(false);
  const [isEditBoundaryOpen, setEditBoundaryOpen] = useState(false);
  const [isDeleteOpen, setDeleteOpen] = useState(false);
  const [deleteRejected, setDeleteRejected] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const isDeleteSubmittingRef = useRef(false);
  const deletedFocusTargetRef = useRef<Nullable<Element>>(null);
  const updateQuote = useUpdateQuote();
  const deleteQuote = useDeleteQuote();
  const deletionFeedback = useQuoteDeletionFeedback();

  const favoriteLabel = quote.isFavorite ? tFavorite("remove") : tFavorite("add");

  function startEdit() {
    if (quote.isSpoiler) {
      setEditBoundaryOpen(true);
      return;
    }
    setEditOpen(true);
  }

  function confirmHiddenEdit() {
    setEditBoundaryOpen(false);
    setEditOpen(true);
  }

  function returnFocusAfterEditBoundary(event: Event) {
    if (isEditOpen) {
      event.preventDefault();
      return;
    }
    returnFocusToMenuTrigger(event);
  }

  function toggleFavorite() {
    updateQuote.mutate(
      { bookId: quote.bookId, input: { isFavorite: !quote.isFavorite }, quoteId: quote.id },
      {
        onError: () => toast.error(tFavorite("error")),
        onSuccess: (updated) =>
          linkSavedToast({
            toastId: toast.success(updated.isFavorite ? tFavorite("added") : tFavorite("removed")),
            write: updated,
          }),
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

  async function removeQuote() {
    if (isDeleteSubmittingRef.current) return;
    isDeleteSubmittingRef.current = true;
    deletedFocusTargetRef.current =
      neighbourQuoteControl(menuTriggerRef.current) ??
      quoteCollectionFocusAnchor(menuTriggerRef.current);
    setDeleteRejected(false);
    const session = captureFeedbackSession();
    try {
      const receipt = await deleteQuote.mutateAsync({ bookId: quote.bookId, quoteId: quote.id });
      if (!isFeedbackSessionCurrent(session)) {
        deletedFocusTargetRef.current = null;
        isDeleteSubmittingRef.current = false;
        setDeleteOpen(false);
        return;
      }
      deletionFeedback.announceQuoteDeleted({ bookId: quote.bookId, receipt, session });
      setDeleteOpen(false);
    } catch (error) {
      deletedFocusTargetRef.current = null;
      isDeleteSubmittingRef.current = false;
      if (classifyMutationError(error).kind === "rejected") {
        setDeleteRejected(true);
        return;
      }
      showUnknownOutcome({
        description: tCommon("outcome.unknownDescription"),
        session,
        title: tCommon("outcome.unknownTitle"),
      });
      setDeleteOpen(false);
    }
  }

  function deletePhase(): ConfirmationPhase {
    if (deleteQuote.isPending) return { kind: "pending" };
    if (deleteRejected) return { kind: "error", message: tDelete("error") };
    return { kind: "ready" };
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
    <div
      className={cn("flex shrink-0 items-center gap-0.5 touch-group-0.25 touch-outer-1", className)}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label={favoriteLabel}
            aria-pressed={quote.isFavorite}
            className="max-sm:touch-target"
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
            aria-label={tActions("menuLabel")}
            className="max-sm:touch-target"
            ref={menuTriggerRef}
            size="icon-sm"
            variant="ghost"
          >
            <UiIcon className="text-muted-foreground" name="more" size={16} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={startEdit}>
            <UiIcon name="edit" size={14} />
            {tActions("edit")}
          </DropdownMenuItem>
          {quote.isSpoiler ? null : (
            <DropdownMenuItem onSelect={() => void copyQuote()}>
              <UiIcon name="copy" size={14} />
              {tActions("copy")}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setDeleteOpen(true)} variant="destructive">
            <UiIcon name="trash" size={14} />
            {tActions("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SpoilerEditBoundaryDialog
        onCloseAutoFocus={returnFocusAfterEditBoundary}
        onConfirm={confirmHiddenEdit}
        onOpenChange={setEditBoundaryOpen}
        open={isEditBoundaryOpen}
      />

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
        onCloseAutoFocus={returnFocusAfterDeleteDialog}
        onConfirm={removeQuote}
        onOpenChange={(open) => {
          if (!open && deleteQuote.isPending) return;
          if (!open) setDeleteRejected(false);
          setDeleteOpen(open);
        }}
        open={isDeleteOpen}
        phase={deletePhase()}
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
