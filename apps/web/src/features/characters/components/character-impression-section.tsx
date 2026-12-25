"use client";

import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";

import type { CharacterRevealControl } from "../model/character-spoiler";

import { firstFocusable } from "../model/character-impression-focus";
import { hasBookImpression } from "./character-book-section";
import { CharacterImpressionCard } from "./character-impression-card";
import { DeleteCharacterImpressionDialog } from "./delete-character-impression-dialog";
import { useCharacterImpressionDialog } from "./use-character-impression-dialog";

type CharacterImpressionSectionProps = {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  reveal: CharacterRevealControl;
};

type EmptyImpressionProps = {
  addRef: RefObject<Nullable<HTMLButtonElement>>;
  onAdd: (trigger: HTMLElement) => void;
  onFocusLost: () => void;
};

type ImpressionDeletion = {
  isDeleted: boolean;
  open: boolean;
};

export function CharacterImpressionSection({
  appearance,
  character,
  fallbackFocusRef,
  reveal,
}: CharacterImpressionSectionProps) {
  const addRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const [deletion, setDeletion] = useState<Nullable<ImpressionDeletion>>(null);

  function focusImpressionAction() {
    const action = firstFocusable([addRef.current, menuRef.current]);
    if (action !== null) {
      action.focus({ preventScroll: true });
      return;
    }
    fallbackFocusRef.current?.focus({ preventScroll: true });
  }

  const impressionDialog = useCharacterImpressionDialog({
    appearance,
    character,
    focusFallback: focusImpressionAction,
    reveal,
  });

  function returnFocusFromDeleteDialog(event: Event) {
    event.preventDefault();
    const menuTrigger = deletion?.isDeleted === true ? null : firstFocusable([menuRef.current]);
    if (menuTrigger === null) {
      focusImpressionAction();
      return;
    }
    menuTrigger.focus();
  }

  return (
    <>
      {hasBookImpression(appearance) ? (
        <CharacterImpressionCard
          appearance={appearance}
          menuRef={menuRef}
          onDelete={() => setDeletion({ isDeleted: false, open: true })}
          onEdit={impressionDialog.open}
          onFocusLost={focusImpressionAction}
          reveal={reveal}
        />
      ) : (
        <EmptyImpression
          addRef={addRef}
          onAdd={impressionDialog.open}
          onFocusLost={focusImpressionAction}
        />
      )}
      {impressionDialog.dialog}
      {deletion === null ? null : (
        <DeleteCharacterImpressionDialog
          bookId={appearance.bookId}
          characterId={character.id}
          onClose={() =>
            setDeletion((current) => (current === null ? null : { ...current, open: false }))
          }
          onCloseAutoFocus={returnFocusFromDeleteDialog}
          onDeleted={() => {
            reveal.conceal("personalImpression");
            setDeletion({ isDeleted: true, open: false });
          }}
          open={deletion.open}
        />
      )}
    </>
  );
}

function EmptyImpression({ addRef, onAdd, onFocusLost }: EmptyImpressionProps) {
  const t = useTranslations("characters.page.hub.impressions");
  const titleId = useId();
  const containerRef = useRefocusWhenRemoved<HTMLElement>(onFocusLost);

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-card/60 px-4 py-3"
      ref={containerRef}
    >
      <div className="flex min-w-0 flex-1 basis-56 items-start gap-2.5">
        <UiIcon className="mt-0.5 text-terracotta" name="quote" size={16} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-sans text-sm font-medium text-foreground" id={titleId}>
            {t("title")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("emptyHint")}</p>
        </div>
      </div>
      <Button
        onClick={(event) => onAdd(event.currentTarget)}
        ref={addRef}
        size="sm"
        variant="secondary"
      >
        <UiIcon name="plus" size={14} />
        {t("add")}
      </Button>
    </section>
  );
}
