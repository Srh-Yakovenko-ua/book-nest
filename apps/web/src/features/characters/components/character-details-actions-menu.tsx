"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, useRouter } from "@/i18n/navigation";

import { characterCatalogArrival } from "../model/character-catalog-arrival";
import { useDeleteCharacterWithUndo } from "../model/use-delete-character-with-undo";
import { DeleteCharacterDialog } from "./delete-character-dialog";

const CHARACTER_COLLECTION_PATH = "/characters";

type CharacterDetailsActionsMenuProps = {
  className?: string;
  editHref: string;
  target: CharacterGlobalTarget;
};

type CharacterGlobalTarget = {
  characterId: string;
  name: string;
};

export function CharacterDetailsActionsMenu({
  className,
  editHref,
  target,
}: CharacterDetailsActionsMenuProps) {
  const t = useTranslations("characters.page");
  const tCard = useTranslations("characters.card");
  const router = useRouter();
  const deleteCharacter = useDeleteCharacterWithUndo();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const opensDialogRef = useRef(false);

  function openDeleteDialog() {
    opensDialogRef.current = true;
    setDeleteOpen(true);
  }

  function skipTriggerFocusWhenDialogOpens(event: Event) {
    if (!opensDialogRef.current) return;
    opensDialogRef.current = false;
    event.preventDefault();
  }

  function returnFocusToTrigger(event: Event) {
    event.preventDefault();
    const trigger = menuTriggerRef.current;
    if (trigger === null || !trigger.isConnected) return;
    trigger.focus({ preventScroll: true });
  }

  function leaveDeletedDetails() {
    setDeleteOpen(false);
    if (menuTriggerRef.current === null) return;
    characterCatalogArrival.requestHeadingFocus();
    router.replace(CHARACTER_COLLECTION_PATH);
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={tCard("menu")}
            className={className}
            ref={menuTriggerRef}
            size="icon"
            variant="outline"
          >
            <UiIcon name="more" size={18} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-60"
          onCloseAutoFocus={skipTriggerFocusWhenDialogOpens}
        >
          <DropdownMenuItem asChild>
            <Link href={editHref}>
              <UiIcon name="edit" size={16} />
              {t("edit")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={openDeleteDialog} variant="destructive">
            <UiIcon name="trash" size={16} />
            {t("deleteAction")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DeleteCharacterDialog
        characterId={target.characterId}
        characterName={target.name}
        isDeleting={deleteCharacter.isPending}
        onCloseAutoFocus={returnFocusToTrigger}
        onConfirm={() => deleteCharacter.deleteWithUndo(target.characterId, leaveDeletedDetails)}
        onOpenChange={setDeleteOpen}
        open={deleteOpen}
      />
    </>
  );
}
