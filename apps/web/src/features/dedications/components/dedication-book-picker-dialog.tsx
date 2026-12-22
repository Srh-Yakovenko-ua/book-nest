"use client";

import type { BookView, Nullable } from "@app/shared";
import type { FormEvent, ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { BrowsedOptions } from "@/components/single-select-picker";
import type { BookSelectOption } from "@/features/books/model/book-select-option";

import { PickerNoEntities } from "@/components/picker-no-entities";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useLibraryPresence } from "@/features/books/api/use-library-presence";
import { BookSingleSelectPicker } from "@/features/books/components/book-single-select-picker";
import { BOOK_CREATE_PATH } from "@/features/books/model/book-create-href";
import { toBookSelectOption } from "@/features/books/model/book-select-option";
import { useBookPickerLabels } from "@/features/books/model/use-book-picker-labels";
import { useRouter } from "@/i18n/navigation";

const DEDICATION_BOOK_FIELD = {
  id: "dedication-book",
  labelId: "dedication-book-label",
} as const;

type DedicationBookPickerDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function DedicationBookPickerDialog({
  onOpenChange,
  open,
}: DedicationBookPickerDialogProps) {
  const tCommon = useTranslations("common");

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-lg" closeLabel={tCommon("close")}>
        {open ? <PickerForm onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function hasNoDedication(book: BookView): boolean {
  return (book.dedication ?? "").trim() === "";
}

function PickerForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations("dedications.picker");
  const tBooks = useTranslations("books");
  const router = useRouter();
  const library = useLibraryPresence();
  const labels = useBookPickerLabels();

  const [selectedBook, setSelectedBook] = useState<Nullable<BookSelectOption>>(null);

  function noticeFor({ optionCount }: BrowsedOptions): ReactNode {
    if (optionCount > 0 || library.kind !== "ready") return null;
    const isLibraryEmpty = library.total === 0;
    return (
      <PickerNoEntities
        action={{
          href: BOOK_CREATE_PATH,
          icon: "plus",
          label: isLibraryEmpty ? tBooks("firstBook.cta") : t("addNewBook"),
        }}
        message={isLibraryEmpty ? t("noBooks") : t("allDedicated")}
      />
    );
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedBook === null) return;
    router.push(`/books/${selectedBook.id}/edit?focus=dedication&from=dedications`);
    onDone();
  }

  return (
    <form className="flex min-w-0 flex-col gap-5" noValidate onSubmit={onSubmit}>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2">
        <Label htmlFor={DEDICATION_BOOK_FIELD.id} id={DEDICATION_BOOK_FIELD.labelId}>
          {tBooks("singlePicker.label")}
        </Label>
        <BookSingleSelectPicker
          baseParams={{ hasDedication: "false" }}
          id={DEDICATION_BOOK_FIELD.id}
          isOffered={hasNoDedication}
          labelledBy={DEDICATION_BOOK_FIELD.labelId}
          labels={labels}
          onChange={(book) => setSelectedBook(toBookSelectOption(book))}
          renderBrowseNotice={noticeFor}
          required
          value={selectedBook}
        />
      </div>

      <DialogFooter>
        <Button onClick={onDone} type="button" variant="secondary">
          {t("cancel")}
        </Button>
        <Button disabled={selectedBook === null} type="submit">
          {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
