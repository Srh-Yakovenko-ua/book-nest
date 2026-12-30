"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type TagActionsMenuProps = {
  name: string;
  onDelete: () => void;
  onEdit: () => void;
  tagId: string;
};

export function TagActionsMenu({ name, onDelete, onEdit, tagId }: TagActionsMenuProps) {
  const t = useTranslations("tags.item");
  const opensDialogRef = useRef(false);

  function openDialog(open: () => void) {
    opensDialogRef.current = true;
    open();
  }

  function skipTriggerFocusWhenDialogOpens(event: Event) {
    if (!opensDialogRef.current) return;
    opensDialogRef.current = false;
    event.preventDefault();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("actions", { name })}
          className="text-muted-foreground hover:text-foreground max-sm:touch-target"
          data-tag-menu-trigger={tagId}
          size="icon-sm"
          variant="ghost"
        >
          <UiIcon name="more" size={18} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-44"
        onCloseAutoFocus={skipTriggerFocusWhenDialogOpens}
      >
        <DropdownMenuItem onSelect={() => openDialog(onEdit)}>
          <UiIcon name="edit" size={16} />
          {t("edit")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => openDialog(onDelete)} variant="destructive">
          <UiIcon name="trash" size={16} />
          {t("delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
