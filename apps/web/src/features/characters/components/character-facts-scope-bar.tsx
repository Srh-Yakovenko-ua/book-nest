"use client";

import type { Nullable } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

import type { CharacterFactBook, CharacterFactBooks } from "../model/character-fact-books";

import { CharacterFactsBookFilter } from "./character-facts-book-filter";

type CharacterFactsScopeBarProps = {
  books: CharacterFactBooks;
  explicitBook: Nullable<CharacterFactBook>;
  onBookChange: (bookId: Nullable<string>) => void;
  onToggleExplicitView: () => void;
  toggleRef: Ref<HTMLButtonElement>;
};

export function CharacterFactsScopeBar({
  books,
  explicitBook,
  onBookChange,
  onToggleExplicitView,
  toggleRef,
}: CharacterFactsScopeBarProps) {
  const t = useTranslations("characters.facts.explicit");

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <CharacterFactsBookFilter
          books={books.books}
          filter={books.filter}
          onChange={onBookChange}
        />
        {books.scoped === null ? null : (
          <Button
            className="self-start sm:self-auto"
            onClick={onToggleExplicitView}
            ref={toggleRef}
            size="sm"
            variant="outline"
          >
            <UiIcon name={explicitBook === null ? "eye" : "eye-off"} size={14} />
            {explicitBook === null ? t("show") : t("hide")}
          </Button>
        )}
      </div>
      {explicitBook === null ? null : (
        <p
          className="flex items-start gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-sm text-foreground"
          role="status"
        >
          <UiIcon className="mt-0.5 shrink-0 text-icon" name="eye" size={14} />
          <span className="min-w-0 wrap-anywhere">
            {t("active", { title: explicitBook.title })}
          </span>
        </p>
      )}
    </>
  );
}
