"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormSection } from "@/features/books";
import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";

import {
  type CharacterRevealControl,
  isFieldHidden,
  revealPropsOf,
} from "../model/character-spoiler";
import { CharacterClampedText } from "./character-clamped-text";
import { CharacterSpoilerField } from "./character-spoiler-field";

type CharacterImpressionCardProps = {
  appearance: BookCharacterView;
  menuRef: RefObject<Nullable<HTMLButtonElement>>;
  onDelete: () => void;
  onEdit: (trigger: Nullable<HTMLElement>) => void;
  onFocusLost: () => void;
  reveal: CharacterRevealControl;
};

export function CharacterImpressionCard({
  appearance,
  menuRef,
  onDelete,
  onEdit,
  onFocusLost,
  reveal,
}: CharacterImpressionCardProps) {
  const t = useTranslations("characters.page.hub.impressions");
  const containerRef = useRefocusWhenRemoved<HTMLDivElement>(onFocusLost);
  const hidden = isFieldHidden(appearance.hiddenFields, "personalImpression");
  const text = appearance.personalImpression?.trim() ?? "";

  return (
    <div ref={containerRef}>
      <FormSection
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                aria-label={t("menu")}
                className="max-sm:touch-target"
                ref={menuRef}
                size="icon-sm"
                variant="ghost"
              >
                <UiIcon className="text-muted-foreground" name="more" size={16} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem onSelect={() => onEdit(menuRef.current)}>
                <UiIcon name="edit" size={14} />
                {t("editMenuItem")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onDelete} variant="destructive">
                <UiIcon name="trash" size={14} />
                {t("delete.menuItem")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
        icon="quote"
        title={t("title")}
      >
        <CharacterSpoilerField
          hidden={hidden}
          label={t("caption")}
          reveal={revealPropsOf(reveal, "personalImpression")}
        >
          <div className="border-l-2 border-l-terracotta/60 pl-3.5">
            <CharacterClampedText
              defaultExpanded={reveal.isRevealed("personalImpression")}
              text={text}
            />
          </div>
        </CharacterSpoilerField>
      </FormSection>
    </div>
  );
}
