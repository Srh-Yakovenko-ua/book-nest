"use client";

import type { BookStoreLinkView, Nullable } from "@app/shared";

import { MAX_STORE_LINKS_PER_BOOK } from "@app/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { FormDialogBody, FormDialogFrame } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { TooltipHint } from "@/components/tooltip-hint";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormDialog } from "@/hooks/use-form-dialog";
import { assertNever } from "@/lib/assert-never";
import { formatStorePrice } from "@/lib/format-price";
import { isHttpsUrl } from "@/lib/is-https-url";
import { cn } from "@/lib/utils";

import { useBookStoreLinks } from "../api/use-book-store-links";
import { useDeleteStoreLinkWithUndo } from "../hooks/use-delete-store-link-with-undo";
import { findBestOfferLinkId } from "../model/best-offer-link";
import { hasMultipleCurrencies, sortStoreLinksByPrice } from "../model/store-link-prices";
import { type StoreLinkBook, StoreLinkForm } from "./store-link-form";

type ListReturn = { kind: "add" } | { kind: "edit"; linkId: string };

type ManageView =
  | { kind: "create" }
  | { kind: "edit"; link: BookStoreLinkView }
  | { kind: "list"; returnTo: Nullable<ListReturn> };

const LIST_VIEW = { kind: "list", returnTo: null } as const satisfies ManageView;

export function StoreLinkManageDialog({
  book,
  onOpenChange,
  open,
}: {
  book: StoreLinkBook;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useTranslations("booksToBuy.storeLinks.manageDialog");
  const tForm = useTranslations("booksToBuy.storeLinkDialog");
  const [view, setView] = useState<ManageView>(LIST_VIEW);
  const dialog = useFormDialog({ onClose: leaveView, open });

  function leaveView() {
    switch (view.kind) {
      case "create":
        setView({ kind: "list", returnTo: { kind: "add" } });
        return;
      case "edit":
        setView({ kind: "list", returnTo: { kind: "edit", linkId: view.link.id } });
        return;
      case "list":
        setView(LIST_VIEW);
        onOpenChange(false);
        return;
      default:
        assertNever(view);
    }
  }

  if (view.kind === "list") {
    return (
      <FormDialogFrame
        {...dialog.frame}
        description={book.title}
        size="standard"
        title={t("title")}
      >
        <StoreLinkList
          book={book}
          onClose={dialog.frame.onRequestClose}
          onCreate={() => setView({ kind: "create" })}
          onEdit={(link) => setView({ kind: "edit", link })}
          returnTo={view.returnTo}
        />
      </FormDialogFrame>
    );
  }

  const isEdit = view.kind === "edit";

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={isEdit ? tForm("editDescription") : tForm("addDescription")}
      headerStart={
        <Button
          className="-ml-2 w-fit text-muted-foreground"
          disabled={dialog.frame.isBusy}
          onClick={dialog.frame.onRequestClose}
          size="sm"
          type="button"
          variant="ghost"
        >
          <UiIcon aria-hidden name="arrow-left" size={16} />
          {t("back")}
        </Button>
      }
      size="standard"
      title={isEdit ? tForm("editTitle") : tForm("addTitle")}
    >
      <StoreLinkForm {...dialog.form} book={book} link={isEdit ? view.link : null} />
    </FormDialogFrame>
  );
}

function focusEditButton({ linkId, list }: { linkId: string; list: Nullable<HTMLUListElement> }) {
  const editButton = list?.querySelector(`[data-edit-link="${linkId}"]`);
  if (editButton instanceof HTMLElement) editButton.focus();
}

function StoreLinkList({
  book,
  onClose,
  onCreate,
  onEdit,
  returnTo,
}: {
  book: StoreLinkBook;
  onClose: () => void;
  onCreate: () => void;
  onEdit: (link: BookStoreLinkView) => void;
  returnTo: Nullable<ListReturn>;
}) {
  const t = useTranslations("booksToBuy.storeLinks");
  const tDialog = useTranslations("booksToBuy.storeLinks.manageDialog");
  const tErrors = useTranslations("books.details.ownership.errors");
  const query = useBookStoreLinks(book.id);
  const { deleteWithUndo, pendingLinkIds } = useDeleteStoreLinkWithUndo(book.id);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const pendingReturnRef = useRef(returnTo);
  const isLoaded = query.data !== undefined;

  useEffect(() => {
    if (!isLoaded) return;
    const target = pendingReturnRef.current;
    pendingReturnRef.current = null;
    if (target === null) return;
    if (target.kind === "add") addButtonRef.current?.focus();
    else focusEditButton({ linkId: target.linkId, list: listRef.current });
  }, [isLoaded]);

  const { bestOffer, storeLinks } = query.data ?? { bestOffer: null, storeLinks: [] };
  const sortedLinks = sortStoreLinksByPrice(storeLinks);
  const bestOfferLinkId = findBestOfferLinkId({ bestOffer, storeLinks });
  const canAddLink = storeLinks.length < MAX_STORE_LINKS_PER_BOOK;

  function removeLink(link: BookStoreLinkView, nextLink: BookStoreLinkView | undefined) {
    if (nextLink === undefined) addButtonRef.current?.focus();
    else focusEditButton({ linkId: nextLink.id, list: listRef.current });
    deleteWithUndo(link);
  }

  function renderLinks() {
    if (query.data === undefined) {
      if (query.isError) return null;
      return (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      );
    }
    if (sortedLinks.length === 0) {
      return (
        <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
          {tDialog("empty")}
        </p>
      );
    }
    return (
      <ul aria-label={tDialog("title")} className="flex min-w-0 flex-col gap-2" ref={listRef}>
        {sortedLinks.map((link, index) => (
          <StoreLinkRow
            deleting={pendingLinkIds.includes(link.id)}
            isCheapest={link.id === bestOfferLinkId}
            key={link.id}
            link={link}
            onDelete={() => removeLink(link, sortedLinks[index + 1])}
            onEdit={() => onEdit(link)}
          />
        ))}
      </ul>
    );
  }

  return (
    <>
      <FormDialogBody>
        {query.data === undefined ? null : (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs text-muted-foreground">
              {canAddLink
                ? tDialog("counter", { count: storeLinks.length, max: MAX_STORE_LINKS_PER_BOOK })
                : tDialog("limitReached")}
            </p>
            {hasMultipleCurrencies(storeLinks) ? (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <UiIcon className="mt-0.5 shrink-0" name="info" size={12} />
                {tDialog("currencyHint")}
              </p>
            ) : null}
          </div>
        )}

        <RefetchErrorBanner
          message={tErrors("storeLinksUnavailable")}
          state={
            query.isError
              ? { isRetrying: query.isFetching, onRetry: () => void query.refetch() }
              : null
          }
        />

        {renderLinks()}
      </FormDialogBody>

      <DialogFooter
        className={cn(
          "mx-0 mb-0 shrink-0 rounded-none border-t border-border px-4 pt-3 pb-[max(--spacing(3),env(safe-area-inset-bottom))] sm:px-6",
          canAddLink && "sm:justify-between",
        )}
      >
        {canAddLink ? (
          <Button onClick={onCreate} ref={addButtonRef} type="button">
            <UiIcon name="plus" size={14} />
            {t("add")}
          </Button>
        ) : null}
        <Button onClick={onClose} type="button" variant="secondary">
          {tDialog("close")}
        </Button>
      </DialogFooter>
    </>
  );
}

function StoreLinkRow({
  deleting,
  isCheapest,
  link,
  onDelete,
  onEdit,
}: {
  deleting: boolean;
  isCheapest: boolean;
  link: BookStoreLinkView;
  onDelete: () => void;
  onEdit: () => void;
}) {
  const t = useTranslations("booksToBuy.storeLinks");
  const tDialog = useTranslations("booksToBuy.storeLinks.manageDialog");
  const locale = useLocale();
  const priceText =
    link.price === null
      ? null
      : formatStorePrice({ currency: link.currency, locale, price: link.price });

  return (
    <li
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2",
        isCheapest ? "border-success/30 bg-success-soft/40" : "border-border bg-muted/30",
      )}
    >
      <UiIcon className="mt-1.5 shrink-0 text-muted-foreground" name="store" size={14} />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 py-0.5">
        <StoreNameLink link={link} />
        {priceText === null ? null : (
          <span
            className={cn(
              "text-sm tabular-nums",
              isCheapest ? "font-semibold text-success" : "text-muted-foreground",
            )}
          >
            {priceText}
          </span>
        )}
        {isCheapest ? (
          <span className="rounded-full bg-success-soft px-2 py-0.5 text-[0.65rem] font-medium text-success">
            {tDialog("cheapest")}
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          aria-label={t("edit", { store: link.storeName })}
          className="max-sm:size-11"
          data-edit-link={link.id}
          onClick={onEdit}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <UiIcon name="edit" size={14} />
        </Button>
        <Button
          aria-label={t("delete", { store: link.storeName })}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive max-sm:size-11"
          disabled={deleting}
          onClick={onDelete}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <UiIcon name="trash" size={14} />
        </Button>
      </div>
    </li>
  );
}

function StoreNameLink({ link }: { link: BookStoreLinkView }) {
  const tCommon = useTranslations("common");

  if (!isHttpsUrl(link.url)) {
    return (
      <span className="min-w-0 truncate text-sm font-medium text-foreground">{link.storeName}</span>
    );
  }

  return (
    <TooltipHint label={link.url}>
      <a
        className="inline-flex min-w-0 items-center gap-1 rounded-md text-sm font-medium text-foreground transition-colors outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
        href={link.url}
        rel="noopener noreferrer"
        target="_blank"
      >
        <span className="min-w-0 truncate">{link.storeName}</span>
        <UiIcon className="text-muted-foreground" name="external" size={12} />
        <span className="sr-only">{tCommon("opensInNewTab")}</span>
      </a>
    </TooltipHint>
  );
}
