"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";

import { useUnlinkCharacter } from "../api/use-unlink-character";
import { getCharacterEditPath } from "../model/character-routes";
import { UnlinkCharacterDialog } from "./unlink-character-dialog";

type CharacterBookActionsMenuProps = {
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onUnlinked: () => void;
  target: CharacterBookTarget;
};

type CharacterBookTarget = {
  bookId: string;
  bookTitle: string;
  characterId: string;
  characterName: string;
};

export function CharacterBookActionsMenu({
  fallbackFocusRef,
  onUnlinked,
  target,
}: CharacterBookActionsMenuProps) {
  const { bookId, characterId } = target;
  const t = useTranslations("characters.page.hub.books.actions");
  const tToast = useTranslations("characters.toast");
  const unlinkCharacter = useUnlinkCharacter();
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const opensDialogRef = useRef(false);
  const unlinkInFlightRef = useRef(false);

  function openUnlinkDialog() {
    opensDialogRef.current = true;
    setUnlinkOpen(true);
  }

  function skipTriggerFocusWhenDialogOpens(event: Event) {
    if (!opensDialogRef.current) return;
    opensDialogRef.current = false;
    event.preventDefault();
  }

  function returnFocusAfterDialog(event: Event) {
    event.preventDefault();
    const trigger = menuTriggerRef.current;
    const focusTarget = trigger?.isConnected === true ? trigger : fallbackFocusRef.current;
    focusTarget?.focus({ preventScroll: true });
  }

  function confirmUnlink() {
    if (unlinkInFlightRef.current) return;
    unlinkInFlightRef.current = true;
    unlinkCharacter.mutate(
      { bookId, characterId },
      {
        onError: () => toast.error(tToast("unlinkError")),
        onSettled: () => {
          unlinkInFlightRef.current = false;
        },
        onSuccess: () => {
          toast.success(tToast("unlinked"));
          setUnlinkOpen(false);
          onUnlinked();
        },
      },
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={t("menu")}
            className="shrink-0 max-sm:size-10"
            ref={menuTriggerRef}
            size="icon"
            variant="outline"
          >
            <UiIcon name="more" size={16} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-60"
          onCloseAutoFocus={skipTriggerFocusWhenDialogOpens}
        >
          <DropdownMenuItem asChild>
            <Link href={getCharacterEditPath({ bookId, characterId })}>
              <UiIcon name="edit" size={16} />
              {t("edit")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={openUnlinkDialog} variant="destructive">
            <UiIcon name="book-x" size={16} />
            {t("unlink")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <UnlinkCharacterDialog
        isUnlinking={unlinkCharacter.isPending}
        names={{ book: target.bookTitle, character: target.characterName }}
        onCloseAutoFocus={returnFocusAfterDialog}
        onConfirm={confirmUnlink}
        onOpenChange={setUnlinkOpen}
        open={unlinkOpen}
        scope={{ bookId, characterId }}
      />
    </>
  );
}
