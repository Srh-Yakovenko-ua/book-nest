"use client";

import type { BookView } from "@app/shared";

import { useTranslations } from "next-intl";

import { FormDialogBody, FormDialogFooter, FormDialogForm } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { BookMultiSelectPicker } from "@/features/books/components/book-multi-select-picker";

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
    <FormDialogForm onSubmit={onDone}>
      <FormDialogBody
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
            event.preventDefault();
          }
        }}
      >
        <BookMultiSelectPicker
          baseParams={ORDERABLE_BOOKS_FILTER}
          noOptions={
            <>
              <span className="font-medium text-ink">{t("noBooks.title")}</span>
              <span className="text-xs">{t("noBooks.hint")}</span>
              <Button onClick={onCreateBook} size="sm" type="button" variant="secondary">
                <UiIcon name="plus" size={16} />
                {t("noBooks.cta")}
              </Button>
            </>
          }
          onSelectedChange={onSelectedChange}
          selected={selected}
        />
      </FormDialogBody>
      <FormDialogFooter
        cancelLabel={t("back")}
        onCancel={onBack}
        submitLabel={t("applySelection")}
      />
    </FormDialogForm>
  );
}
