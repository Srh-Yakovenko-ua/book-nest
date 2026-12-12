"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { Unlink } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TooltipHint } from "@/components/tooltip-hint";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type NoteActionsMenuProps = {
  onDelete: () => void;
  onEdit: Nullable<() => void>;
  onUnlink?: () => void;
  triggerRef: RefObject<Nullable<HTMLButtonElement>>;
};

export function NoteActionsMenu({ onDelete, onEdit, onUnlink, triggerRef }: NoteActionsMenuProps) {
  const t = useTranslations("notes");

  return (
    <DropdownMenu>
      <TooltipHint label={t("card.menu")}>
        <DropdownMenuTrigger asChild>
          <Button aria-label={t("card.menu")} ref={triggerRef} size="icon-sm" variant="ghost">
            <UiIcon className="text-muted-foreground" name="more" size={16} />
          </Button>
        </DropdownMenuTrigger>
      </TooltipHint>
      <DropdownMenuContent align="end" className="w-auto">
        {onEdit === null ? null : (
          <>
            <DropdownMenuItem onSelect={onEdit}>
              <UiIcon name="edit" size={14} />
              {t("actions.edit")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {onUnlink === undefined ? null : (
          <>
            <DropdownMenuItem onSelect={onUnlink}>
              <Unlink aria-hidden size={14} />
              {t("actions.unlinkCharacter")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onSelect={onDelete} variant="destructive">
          <UiIcon name="trash" size={14} />
          {t("actions.delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
