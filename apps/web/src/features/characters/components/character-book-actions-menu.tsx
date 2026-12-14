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
  bookId: string;
  characterId: string;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onUnlinked: () => void;
};

export function CharacterBookActionsMenu({
  bookId,
  characterId,
  fallbackFocusRef,
  onUnlinked,
}: CharacterBookActionsMenuProps) {
  const t = useTranslations("characters.page.hub.books.actions");
  const tToast = useTranslations("characters.toast");
  const unlinkCharacter = useUnlinkCharacter();
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  function returnFocusAfterDialog(event: Event) {
    event.preventDefault();
    const trigger = menuTriggerRef.current;
    const target = trigger?.isConnected === true ? trigger : fallbackFocusRef.current;
    target?.focus({ preventScroll: true });
  }

  function confirmUnlink() {
    unlinkCharacter.mutate(
      { bookId, characterId },
      {
        onError: () => toast.error(tToast("unlinkError")),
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
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem asChild>
            <Link href={getCharacterEditPath({ bookId, characterId })}>
              <UiIcon name="edit" size={16} />
              {t("edit")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setUnlinkOpen(true)} variant="destructive">
            <UiIcon name="book-x" size={16} />
            {t("unlink")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <UnlinkCharacterDialog
        isUnlinking={unlinkCharacter.isPending}
        onCloseAutoFocus={returnFocusAfterDialog}
        onConfirm={confirmUnlink}
        onOpenChange={setUnlinkOpen}
        open={unlinkOpen}
        scope={{ bookId, characterId }}
      />
    </>
  );
}
