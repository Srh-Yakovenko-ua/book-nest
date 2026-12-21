"use client";

import type { BookCharacterView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { captureSession, isCurrentSession } from "@/lib/auth-bridge";

import type { CharacterImpressionFormTarget } from "../model/character-impression-form";

import { characterDetailsQueryOptions, useCharacterDetails } from "../api/use-character-details";
import { characterImpressionFormTargetOf } from "../model/character-impression-form";
import { CharacterImpressionFormDialog } from "./character-impression-form-dialog";

type CharacterImpressionAddButtonProps = {
  appearances: readonly BookCharacterView[];
  characterId: string;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onOpenBook: (bookId: string) => void;
};

type ImpressionAddSession = {
  bookId: string;
  session: number;
  target: CharacterImpressionFormTarget;
};

type ImpressionBookDialogProps = {
  characterId: string;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  returnFocusRef: RefObject<Nullable<HTMLElement>>;
  session: ImpressionAddSession;
};

export function CharacterImpressionAddButton({
  appearances,
  characterId,
  fallbackFocusRef,
  onOpenBook,
}: CharacterImpressionAddButtonProps) {
  const t = useTranslations("characters.page.hub.impressions");
  const queryClient = useQueryClient();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<Nullable<HTMLElement>>(null);
  const [isLoading, setLoading] = useState(false);
  const [session, setSession] = useState<Nullable<ImpressionAddSession>>(null);
  const [onlyAppearance, ...otherAppearances] = appearances;

  async function chooseBook(bookId: string) {
    if (isLoading) return;
    returnFocusRef.current = triggerRef.current;
    setLoading(true);
    const scope = captureSession();
    try {
      const details = await queryClient.fetchQuery(
        characterDetailsQueryOptions({ characterId, contextBookId: bookId }),
      );
      const appearance = details.appearances.find((entry) => entry.bookId === bookId);
      if (appearance === undefined) {
        toast.error(t("overview.openError"));
        return;
      }
      const target = characterImpressionFormTargetOf(appearance);
      if (target === null || appearance.personalImpressionIsSpoiler) {
        toast.info(t("overview.revealFirst"));
        onOpenBook(bookId);
        return;
      }
      setSession((current) => ({ bookId, session: (current?.session ?? 0) + 1, target }));
    } catch {
      if (isCurrentSession(scope)) toast.error(t("overview.openError"));
    } finally {
      setLoading(false);
    }
  }

  if (onlyAppearance === undefined) return null;

  const label = (
    <>
      <UiIcon name="plus" size={14} />
      {t("add")}
    </>
  );
  const dialog =
    session === null ? null : (
      <ImpressionBookDialog
        characterId={characterId}
        fallbackFocusRef={fallbackFocusRef}
        key={session.session}
        returnFocusRef={returnFocusRef}
        session={session}
      />
    );

  if (otherAppearances.length === 0) {
    return (
      <>
        <Button
          loading={isLoading}
          onClick={() => void chooseBook(onlyAppearance.bookId)}
          ref={triggerRef}
          size="sm"
          variant="secondary"
        >
          {label}
        </Button>
        {dialog}
      </>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button loading={isLoading} ref={triggerRef} size="sm" variant="secondary">
            {label}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>{t("overview.chooseBook")}</DropdownMenuLabel>
          {appearances.map((appearance) => (
            <DropdownMenuItem
              key={appearance.bookId}
              onSelect={() => void chooseBook(appearance.bookId)}
            >
              <UiIcon name="book" size={14} />
              <span className="line-clamp-2 min-w-0">{appearance.book.title}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog}
    </>
  );
}

function ImpressionBookDialog({
  characterId,
  fallbackFocusRef,
  returnFocusRef,
  session,
}: ImpressionBookDialogProps) {
  const details = useCharacterDetails({ characterId, contextBookId: session.bookId });
  const [open, setOpen] = useState(true);
  const appearance = details.data?.appearances.find((entry) => entry.bookId === session.bookId);

  if (details.data === undefined || appearance === undefined) return null;

  return (
    <CharacterImpressionFormDialog
      appearance={appearance}
      character={details.data}
      focusFallback={() => fallbackFocusRef.current?.focus({ preventScroll: true })}
      onClose={() => setOpen(false)}
      onSpoilerSaved={() => undefined}
      open={open}
      returnFocusRef={returnFocusRef}
      target={session.target}
    />
  );
}
