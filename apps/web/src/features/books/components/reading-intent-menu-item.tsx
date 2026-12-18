"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

import type { ReadingIntent } from "../model/book-reading-action";

import { READING_INTENT_PRESENTATION } from "../model/book-reading-action";

type ReadingIntentMenuItemProps = {
  disabled?: boolean;
  intent: ReadingIntent;
  onOpen: (intent: ReadingIntent) => void;
};

export function ReadingIntentMenuItem({ disabled, intent, onOpen }: ReadingIntentMenuItemProps) {
  const t = useTranslations("books.details.reading.intents");
  const { icon, labelKey } = READING_INTENT_PRESENTATION[intent];

  return (
    <DropdownMenuItem disabled={disabled} onSelect={() => onOpen(intent)}>
      <UiIcon name={icon} size={16} />
      {t(labelKey)}
    </DropdownMenuItem>
  );
}
