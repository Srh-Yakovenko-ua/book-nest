"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { FormEvent } from "react";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useRouter } from "@/i18n/navigation";

import { useCharacterBookSeriesLabel } from "../model/use-character-book-series-label";
import { CharacterBookCover } from "./character-book-cover";

type CharacterExploreBookDialogProps = {
  appearances: readonly BookCharacterView[];
  hrefOf: (bookId: string) => string;
  onCloseAutoFocus: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  title: string;
};

type ExploreBookFormProps = Pick<
  CharacterExploreBookDialogProps,
  "appearances" | "hrefOf" | "title"
> & {
  onClose: () => void;
};

export function CharacterExploreBookDialog({
  appearances,
  hrefOf,
  onCloseAutoFocus,
  onOpenChange,
  open,
  title,
}: CharacterExploreBookDialogProps) {
  const t = useTranslations("characters.page.hub.explore.picker");

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="sm:max-w-md"
        closeLabel={t("close")}
        onCloseAutoFocus={onCloseAutoFocus}
        onOpenAutoFocus={focusFirstBook}
      >
        <ExploreBookForm
          appearances={appearances}
          hrefOf={hrefOf}
          onClose={() => onOpenChange(false)}
          title={title}
        />
      </DialogContent>
    </Dialog>
  );
}

function ExploreBookForm({ appearances, hrefOf, onClose, title }: ExploreBookFormProps) {
  const t = useTranslations("characters.page.hub.explore.picker");
  const seriesLabelOf = useCharacterBookSeriesLabel();
  const router = useRouter();
  const optionIdPrefix = useId();
  const [bookId, setBookId] = useState<Nullable<string>>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (bookId === null) return;
    router.push(hrefOf(bookId));
    onClose();
  }

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={onSubmit}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{t("description")}</DialogDescription>
      </DialogHeader>

      <RadioGroup
        aria-label={t("books")}
        className="max-h-72 gap-1 overflow-y-auto rounded-lg border border-border p-1"
        onValueChange={setBookId}
        value={bookId ?? ""}
      >
        {appearances.map(({ book }) => {
          const optionId = `${optionIdPrefix}-${book.id}`;
          const seriesLabel = seriesLabelOf(book.series);

          return (
            <Label
              className="cursor-pointer items-center gap-3 rounded-lg px-2 py-2 font-normal transition-colors hover:bg-secondary/60"
              htmlFor={optionId}
              key={book.id}
            >
              <RadioGroupItem id={optionId} value={book.id} />
              <CharacterBookCover className="w-8" cover={book.cover} seed={book.id} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm leading-snug wrap-anywhere">
                <span className="font-medium text-ink">{book.title}</span>
                {seriesLabel === null ? null : (
                  <span className="text-xs text-muted-foreground">{seriesLabel}</span>
                )}
              </span>
            </Label>
          );
        })}
      </RadioGroup>

      <DialogFooter>
        <Button onClick={onClose} type="button" variant="secondary">
          {t("cancel")}
        </Button>
        <Button disabled={bookId === null} type="submit">
          {t("submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function focusFirstBook(event: Event) {
  event.preventDefault();
  if (!(event.currentTarget instanceof HTMLElement)) return;
  event.currentTarget.querySelector<HTMLElement>('[data-slot="radio-group-item"]')?.focus();
}
