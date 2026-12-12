"use client";

import type { Nullable } from "@app/shared";
import type { FormEvent } from "react";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import type { BookSelectOption } from "@/features/books/model/book-select-option";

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
import { BookSingleSelectPicker } from "@/features/books/components/book-single-select-picker";
import { toBookSelectOption } from "@/features/books/model/book-select-option";

import { useCreateCharacterInBook } from "../api/use-create-character-in-book";
import { toLinkExistingCharacterInBook } from "../model/add-character-schema";

type AddAppearanceFormProps = Pick<
  CharacterAddAppearanceDialogProps,
  "characterId" | "linkedBookIds" | "onLinked"
> & {
  onCancel: () => void;
};

type CharacterAddAppearanceDialogProps = {
  characterId: string;
  linkedBookIds: readonly string[];
  onLinked: (bookId: string) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function CharacterAddAppearanceDialog({
  characterId,
  linkedBookIds,
  onLinked,
  onOpenChange,
  open,
}: CharacterAddAppearanceDialogProps) {
  const t = useTranslations("characters.page.hub.books.addAppearance");
  const linkedRef = useRef(false);

  function keepFocusOnLinkedBook(event: Event) {
    if (!linkedRef.current) return;
    linkedRef.current = false;
    event.preventDefault();
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="sm:max-w-lg"
        closeLabel={t("close")}
        onCloseAutoFocus={keepFocusOnLinkedBook}
      >
        <AddAppearanceForm
          characterId={characterId}
          linkedBookIds={linkedBookIds}
          onCancel={() => onOpenChange(false)}
          onLinked={(bookId) => {
            linkedRef.current = true;
            onLinked(bookId);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function AddAppearanceForm({
  characterId,
  linkedBookIds,
  onCancel,
  onLinked,
}: AddAppearanceFormProps) {
  const t = useTranslations("characters.page.hub.books.addAppearance");
  const tPicker = useTranslations("characters.page.hub.books.addAppearance.picker");
  const labelId = useId();
  const pickerId = useId();
  const [book, setBook] = useState<Nullable<BookSelectOption>>(null);
  const linkCharacter = useCreateCharacterInBook();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (book === null) return;
    linkCharacter.mutate(
      { bookId: book.id, input: toLinkExistingCharacterInBook(characterId) },
      {
        onError: () => toast.error(t("linkError")),
        onSuccess: () => {
          toast.success(t("linked", { title: book.title }));
          onLinked(book.id);
        },
      },
    );
  }

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-2">
        <Label htmlFor={pickerId} id={labelId}>
          {t("book")}
        </Label>
        <BookSingleSelectPicker
          excludedBookIds={linkedBookIds}
          id={pickerId}
          labelledBy={labelId}
          labels={{
            change: tPicker("change"),
            collapse: tPicker("collapse"),
            empty: tPicker("empty"),
            loadError: tPicker("loadError"),
            loading: tPicker("loading"),
            loadMoreError: tPicker("loadMoreError"),
            noMatch: tPicker("noMatch"),
            results: tPicker("results"),
            resultsCount: (count) => tPicker("resultsCount", { count }),
            retry: tPicker("retry"),
            search: tPicker("search"),
          }}
          onChange={(next) => setBook(toBookSelectOption(next))}
          required
          value={book}
        />
      </div>

      <DialogFooter>
        <Button
          disabled={linkCharacter.isPending}
          onClick={onCancel}
          type="button"
          variant="secondary"
        >
          {t("cancel")}
        </Button>
        <Button
          disabled={book === null || linkCharacter.isPending}
          loading={linkCharacter.isPending}
          type="submit"
        >
          {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
