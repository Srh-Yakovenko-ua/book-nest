"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";
import { TooltipHint } from "@/components/tooltip-hint";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link, useRouter } from "@/i18n/navigation";

import type { CharacterDetailsMode } from "../model/character-details-context";

import { CHARACTER_GLOBAL_VIEW, getCharacterDetailsPath } from "../model/character-routes";
import { useCharacterDetailsTab } from "../model/use-character-details-query";

type CharacterContextSelectProps = {
  appearances: BookCharacterView[];
  characterId: string;
  mode: CharacterDetailsMode;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  triggerRef: RefObject<Nullable<HTMLButtonElement>>;
};

export function CharacterContextSelect({
  appearances,
  characterId,
  mode,
  onOpenChange,
  open,
  triggerRef,
}: CharacterContextSelectProps) {
  const t = useTranslations("characters.page");
  const router = useRouter();
  const labelId = useId();
  const [tab] = useCharacterDetailsTab();

  if (appearances.length === 0) return null;

  const value = mode.kind === "book" ? mode.bookId : CHARACTER_GLOBAL_VIEW;
  const activeBook =
    mode.kind === "book"
      ? appearances.find((appearance) => appearance.bookId === mode.bookId)?.book
      : undefined;

  function selectContext(next: string) {
    if (next === value) return;
    router.push(
      next === CHARACTER_GLOBAL_VIEW
        ? getCharacterDetailsPath({ characterId, tab, view: CHARACTER_GLOBAL_VIEW })
        : getCharacterDetailsPath({ bookId: next, characterId, tab }),
    );
  }

  const trigger = (
    <SelectTrigger
      aria-labelledby={labelId}
      className="w-full min-w-0 data-[size=default]:h-10"
      ref={triggerRef}
    >
      <SelectValue />
    </SelectTrigger>
  );

  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
      <span
        className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-muted-foreground"
        id={labelId}
      >
        <UiIcon className="text-brand" name="book-open-text" size={16} />
        {t("contextLabel")}
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="min-w-0 flex-1">
          <Select
            onOpenChange={onOpenChange}
            onValueChange={selectContext}
            open={open}
            value={value}
          >
            {activeBook === undefined ? (
              trigger
            ) : (
              <TooltipHint label={activeBook.title}>{trigger}</TooltipHint>
            )}
            <SelectContent>
              <SelectItem value={CHARACTER_GLOBAL_VIEW}>{t("globalProfile")}</SelectItem>
              {appearances.map((appearance) => (
                <SelectItem key={appearance.bookId} value={appearance.bookId}>
                  {appearance.book.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {activeBook === undefined ? null : (
          <Button asChild className="h-10 shrink-0" variant="ghost">
            <Link
              aria-label={t("hub.context.bookLinkLabel", { title: activeBook.title })}
              href={`/books/${activeBook.id}`}
            >
              <UiIcon name="external" size={16} />
              <span className="max-sm:sr-only">{t("hub.context.bookLink")}</span>
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
