"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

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

import { useDeleteCharacterWithUndo } from "../model/use-delete-character-with-undo";
import { DeleteCharacterDialog } from "./delete-character-dialog";

type CharacterDetailsActionsMenuProps = {
  characterId: string;
  className?: string;
  editHref: string;
};

export function CharacterDetailsActionsMenu({
  characterId,
  className,
  editHref,
}: CharacterDetailsActionsMenuProps) {
  const t = useTranslations("characters.page");
  const tCard = useTranslations("characters.card");
  const router = useRouter();
  const deleteCharacter = useDeleteCharacterWithUndo();
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button aria-label={tCard("menu")} className={className} size="icon" variant="outline">
            <UiIcon name="more" size={18} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem asChild>
            <Link href={editHref}>
              <UiIcon name="edit" size={16} />
              {t("edit")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setDeleteOpen(true)} variant="destructive">
            <UiIcon name="trash" size={16} />
            {t("deleteAction")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DeleteCharacterDialog
        characterId={characterId}
        isDeleting={deleteCharacter.isPending}
        onConfirm={() =>
          deleteCharacter.deleteWithUndo(characterId, () => {
            setDeleteOpen(false);
            router.push("/my-library");
          })
        }
        onOpenChange={setDeleteOpen}
        open={deleteOpen}
      />
    </>
  );
}
