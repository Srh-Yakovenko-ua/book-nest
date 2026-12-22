"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BookMultiSelectPicker } from "@/features/books/components/book-multi-select-picker";
import { BookPickerDialogFrame } from "@/features/books/components/book-picker-dialog-frame";

import { ORDERABLE_BOOKS_FILTER } from "../model/orderable-books";

export function CreateOrderBookPickerView({
  onBack,
  onCreateBook,
  onDone,
  onSelectedChange,
  selected,
}: {
  onBack: () => void;
  onCreateBook: () => void;
  onDone: () => void;
  onSelectedChange: (books: BookView[]) => void;
  selected: BookView[];
}) {
  const t = useTranslations("delivery.createOrder.bookPicker");
  return (
    <BookPickerDialogFrame
      footer={
        <Button className="sm:min-w-32" onClick={onDone}>
          {t("applySelection")}
        </Button>
      }
      header={
        <DialogHeader>
          <Button className="w-fit max-md:min-h-11" onClick={onBack} size="sm" variant="ghost">
            <UiIcon name="arrow-left" size={16} />
            {t("back")}
          </Button>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
      }
    >
      <BookMultiSelectPicker
        baseParams={ORDERABLE_BOOKS_FILTER}
        noOptions={
          <>
            <span className="font-medium text-ink">{t("noBooks.title")}</span>
            <span className="text-xs">{t("noBooks.hint")}</span>
            <Button onClick={onCreateBook} size="sm" variant="secondary">
              <UiIcon name="plus" size={16} />
              {t("noBooks.cta")}
            </Button>
          </>
        }
        onSelectedChange={onSelectedChange}
        selected={selected}
      />
    </BookPickerDialogFrame>
  );
}
