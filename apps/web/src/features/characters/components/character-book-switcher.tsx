"use client";

import type { BookCharacterView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type CharacterBookSwitcherProps = {
  appearances: readonly BookCharacterView[];
  currentBookId: string;
  onSelect: (bookId: string) => void;
};

export function CharacterBookSwitcher({
  appearances,
  currentBookId,
  onSelect,
}: CharacterBookSwitcherProps) {
  const t = useTranslations("characters.page.hub.books.switcher");
  const positionId = useId();
  const changeId = useId();
  const position = appearances.findIndex((appearance) => appearance.bookId === currentBookId) + 1;

  return (
    <Select onValueChange={onSelect} value={currentBookId}>
      <SelectTrigger
        aria-labelledby={`${positionId} ${changeId}`}
        className="w-full min-w-0 data-[size=default]:h-10"
      >
        <SelectValue className="font-medium text-foreground" id={positionId}>
          {t("position", { position, total: appearances.length })}
        </SelectValue>
        <span className="ml-auto min-w-0 truncate text-muted-foreground" id={changeId}>
          {t("change")}
        </span>
      </SelectTrigger>
      <SelectContent className="w-(--radix-select-trigger-width)">
        {appearances.map((appearance) => (
          <SelectItem className="wrap-anywhere" key={appearance.bookId} value={appearance.bookId}>
            {appearance.book.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
