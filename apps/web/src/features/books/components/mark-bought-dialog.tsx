"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";

import { FormDialogBody, FormDialogFrame } from "@/components/form-dialog-frame";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { useBookStoreLinks } from "@/features/books-to-buy";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";

import { MarkBoughtForm } from "./mark-bought-form";

type MarkBoughtDialogProps = {
  book: BookView;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  open: boolean;
};

export function MarkBoughtDialog({ book, onOpenChange, onSuccess, open }: MarkBoughtDialogProps) {
  const t = useTranslations("books.details.ownership.buyConfirm");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      size="standard"
      title={t("title")}
    >
      <MarkBoughtContent {...dialog.form} book={book} onSuccess={onSuccess} />
    </FormDialogFrame>
  );
}

function MarkBoughtContent({
  book,
  onSuccess,
  ...controls
}: FormDialogControls & { book: BookView; onSuccess?: () => void }) {
  const tErrors = useTranslations("books.details.ownership.errors");
  const query = useBookStoreLinks(book.id);
  const { bestOffer, storeLinks } = query.data ?? { bestOffer: null, storeLinks: [] };
  const hasNoLinks = query.data === undefined;

  if (!query.isFetched && hasNoLinks) {
    return (
      <FormDialogBody>
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </FormDialogBody>
    );
  }

  return (
    <>
      <div className={hasNoLinks ? "shrink-0 px-4 pt-4 sm:px-6" : undefined}>
        <RefetchErrorBanner
          message={tErrors("storeLinksUnavailable")}
          state={
            hasNoLinks
              ? { isRetrying: query.isFetching, onRetry: () => void query.refetch() }
              : null
          }
        />
      </div>
      <MarkBoughtForm
        {...controls}
        bestOffer={bestOffer}
        book={book}
        onSuccess={onSuccess}
        storeLinks={storeLinks}
      />
    </>
  );
}
