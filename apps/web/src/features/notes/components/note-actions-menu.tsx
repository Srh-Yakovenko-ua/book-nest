"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useId } from "react";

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
  isTextHidden: boolean;
  onDelete: () => void;
  onEdit: Nullable<() => void>;
  onUnlink?: () => void;
  triggerRef: RefObject<Nullable<HTMLButtonElement>>;
};

export function NoteActionsMenu({
  isTextHidden,
  onDelete,
  onEdit,
  onUnlink,
  triggerRef,
}: NoteActionsMenuProps) {
  const t = useTranslations("notes");
  const hiddenReasonId = useId();
  const isEditBlocked = onEdit !== null && isTextHidden;

  return (
    <DropdownMenu>
      <TooltipHint label={t("card.menu")}>
        <DropdownMenuTrigger asChild>
          <Button
            aria-describedby={isEditBlocked ? hiddenReasonId : undefined}
            aria-label={t("card.menu")}
            ref={triggerRef}
            size="icon-sm"
            variant="ghost"
          >
            <UiIcon className="text-muted-foreground" name="more" size={16} />
          </Button>
        </DropdownMenuTrigger>
      </TooltipHint>
      {isEditBlocked ? (
        <span className="sr-only" id={hiddenReasonId}>
          {t("actions.hiddenTextReason")}
        </span>
      ) : null}
      <DropdownMenuContent align="end" className="w-auto">
        {onEdit === null ? null : (
          <>
            <DropdownMenuItem disabled={isTextHidden} onSelect={onEdit}>
              <UiIcon name="edit" size={14} />
              <span className="flex flex-col">
                {t("actions.edit")}
                {isTextHidden ? (
                  <span className="text-xs text-muted-foreground">
                    {t("actions.hiddenTextReason")}
                  </span>
                ) : null}
              </span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {onUnlink === undefined ? null : (
          <DropdownMenuItem onSelect={onUnlink}>
            <UiIcon name="link" size={14} />
            {t("actions.unlinkCharacter")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={onDelete} variant="destructive">
          <UiIcon name="trash" size={14} />
          {t("actions.delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
