"use client";

import type { Nullable } from "@app/shared";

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

import type { RelationshipActions, RelationshipBookDetails } from "../model/relationship-adapter";

type RelationshipActionsMenuProps = {
  actions: RelationshipActions;
  hasHiddenValues: boolean;
  label?: string;
  ownBookDetails?: Nullable<RelationshipBookDetails>;
  participantNames: { source: string; target: string };
  relationshipId: string;
};

export function RelationshipActionsMenu({
  actions,
  hasHiddenValues,
  label,
  ownBookDetails = null,
  participantNames,
  relationshipId,
}: RelationshipActionsMenuProps) {
  const t = useTranslations("relationships.card.actions");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { onDelete, onEdit, onRemoveBookDetails } = actions;
  const removeBookDetails =
    onRemoveBookDetails === undefined || ownBookDetails === null
      ? null
      : () => onRemoveBookDetails({ ...ownBookDetails, relationshipId });
  const hasRemovals = removeBookDetails !== null || onDelete !== undefined;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={label ?? t("menu", participantNames)}
          className="relative z-10 -mt-1 -mr-1 shrink-0 max-sm:touch-target"
          ref={triggerRef}
          size="icon-sm"
          variant="ghost"
        >
          <UiIcon className="text-muted-foreground" name="more" size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onEdit === undefined ? null : (
          <DropdownMenuItem
            onSelect={() =>
              onEdit(relationshipId, { hasHiddenValues, returnFocusTo: triggerRef.current })
            }
          >
            <UiIcon name="edit" size={14} />
            {t("edit")}
          </DropdownMenuItem>
        )}
        {onEdit === undefined || !hasRemovals ? null : <DropdownMenuSeparator />}
        {removeBookDetails === null ? null : (
          <DropdownMenuItem onSelect={removeBookDetails} variant="destructive">
            <UiIcon name="x-circle" size={14} />
            {t("removeBookDetails")}
          </DropdownMenuItem>
        )}
        {onDelete === undefined ? null : (
          <DropdownMenuItem onSelect={() => onDelete(relationshipId)} variant="destructive">
            <UiIcon name="trash" size={14} />
            {t("delete")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
