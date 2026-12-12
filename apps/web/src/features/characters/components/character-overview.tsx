"use client";

import type { BookCharacterView, CharacterDetailsView, Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";
import { Fragment, useEffectEvent, useLayoutEffect, useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FormSection } from "@/features/books";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";

import type { CharacterFactBookChoice } from "../model/character-fact-books";

import { type CharacterFactsSummary, factsTotalOf } from "../api/character-facts-summary";
import { heroDescriptionOf } from "../model/character-hero-description";
import { characterImpressionPreviewsOf } from "../model/character-impression-previews";
import { type CharacterRevealControl, isFieldHidden } from "../model/character-spoiler";
import { CharacterAliasCard, hasAliases } from "./character-alias-card";
import { CharacterFormsSection } from "./character-forms-section";
import { CharacterImpressionAddButton } from "./character-impression-add-button";
import { CharacterImpressionPreviews } from "./character-impression-previews";
import { CharacterFactsNoBook, CharacterRecentFacts } from "./character-recent-facts";
import {
  type CharacterFactCreateDialogOptions,
  useCharacterFactCreateDialog,
} from "./use-character-fact-create-dialog";

export type CharacterOverviewNotes = {
  addAction: ReactNode;
  recent: ReactNode;
  total: Nullable<number>;
};

export type CharacterRailBlocks = {
  appearances: ReactNode;
  attitude: ReactNode;
  explore: ReactNode;
  quickInfo: ReactNode;
  relationships: ReactNode;
};

type CharacterOverviewProps = {
  appearances: readonly BookCharacterView[];
  character: CharacterDetailsView;
  editHref: string;
  factBooks: Nullable<CharacterFactBookChoice>;
  facts: CharacterFactsSummary;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  inlineRail: Nullable<CharacterRailBlocks>;
  notes: CharacterOverviewNotes;
  onAddRelationship: () => void;
  onOpenAllFacts: () => void;
  onOpenAllImpressions: () => void;
  onOpenBook: (bookId: string) => void;
  onOpenBooks: () => void;
  onShowBookRecords: (bookId: string) => void;
  relationshipTotal: Nullable<number>;
  reveal: CharacterRevealControl;
};

type GrowActionsProps = {
  characterId: string;
  editHref: string;
  factAction: GrowFactAction;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  impressionAction: ReactNode;
  noteAction: ReactNode;
  onAddRelationship: () => void;
};

type GrowFactAction =
  | {
      books: CharacterFactBookChoice;
      kind: "create";
      onShowBookRecords: (bookId: string) => void;
    }
  | { kind: "none" };

export function CharacterOverview({
  appearances,
  character,
  editHref,
  factBooks,
  facts,
  fallbackFocusRef,
  inlineRail,
  notes,
  onAddRelationship,
  onOpenAllFacts,
  onOpenAllImpressions,
  onOpenBook,
  onOpenBooks,
  onShowBookRecords,
  relationshipTotal,
  reveal,
}: CharacterOverviewProps) {
  const impressionPreviews = characterImpressionPreviewsOf(appearances);
  const hasProfileText =
    heroDescriptionOf(character) !== null ||
    hasAliases({ appearance: undefined, character }) ||
    character.forms.length > 0 ||
    isFieldHidden(character.hiddenFields, "forms");
  const hasNoFacts = factsTotalOf(facts) === 0;
  const isMinimal =
    !hasProfileText &&
    impressionPreviews.length === 0 &&
    hasNoFacts &&
    relationshipTotal === 0 &&
    notes.total === 0;
  const impressionAction =
    appearances.length === 0 ? null : (
      <CharacterImpressionAddButton
        appearances={appearances}
        characterId={character.id}
        fallbackFocusRef={fallbackFocusRef}
        onOpenBook={onOpenBook}
      />
    );

  const growActions = isMinimal ? (
    <GrowActions
      characterId={character.id}
      editHref={editHref}
      factAction={
        factBooks === null
          ? { kind: "none" }
          : { books: factBooks, kind: "create", onShowBookRecords }
      }
      fallbackFocusRef={fallbackFocusRef}
      impressionAction={impressionAction}
      noteAction={notes.addAction}
      onAddRelationship={onAddRelationship}
    />
  ) : null;
  const otherNames = (
    <>
      <CharacterAliasCard appearance={undefined} character={character} reveal={reveal} />
      <CharacterFormsSection character={character} reveal={reveal} />
    </>
  );
  const recentFacts = isMinimal ? null : factBooks === null ? (
    <CharacterFactsNoBook onOpenBooks={onOpenBooks} />
  ) : (
    <CharacterRecentFacts
      books={factBooks}
      characterId={character.id}
      facts={facts}
      onOpenAll={onOpenAllFacts}
      onShowBookRecords={onShowBookRecords}
    />
  );
  const impressions =
    appearances.length === 0 || isMinimal ? null : (
      <CharacterImpressionPreviews
        addAction={impressionAction}
        onOpenAll={onOpenAllImpressions}
        onOpenBook={onOpenBook}
        previews={impressionPreviews}
      />
    );

  const recentNotes = isMinimal ? null : notes.recent;
  const blocks: [string, ReactNode][] =
    inlineRail === null
      ? [
          ["grow", growActions],
          ["other-names", otherNames],
          ["recent-facts", recentFacts],
          ["impressions", impressions],
          ["recent-notes", recentNotes],
        ]
      : [
          ["quick-info", inlineRail.quickInfo],
          ["grow", growActions],
          ["recent-facts", recentFacts],
          ["recent-notes", impressions === null ? recentNotes : null],
          ["relationships", inlineRail.relationships],
          ["explore", inlineRail.explore],
          ["attitude", inlineRail.attitude],
          ["impressions", impressions],
          ["recent-notes-after-impressions", impressions === null ? null : recentNotes],
          ["other-names", otherNames],
          ["appearances", inlineRail.appearances],
        ];

  return (
    <>
      {blocks.map(([key, block]) => (
        <Fragment key={key}>{block}</Fragment>
      ))}
    </>
  );
}

function GrowActions({
  characterId,
  editHref,
  factAction,
  fallbackFocusRef,
  impressionAction,
  noteAction,
  onAddRelationship,
}: GrowActionsProps) {
  const t = useTranslations("characters.page.hub.grow");
  const actionsRef = useRef<HTMLDivElement>(null);
  const focusFallback = useEffectEvent(() => {
    fallbackFocusRef.current?.focus({ preventScroll: true });
  });

  useLayoutEffect(() => {
    const actions = actionsRef.current;
    return () => {
      if (actions?.contains(document.activeElement)) focusFallback();
    };
  }, []);

  return (
    <FormSection description={t("description")} icon="sparkles" title={t("title")}>
      <div className="flex flex-wrap gap-2" ref={actionsRef}>
        <Button asChild size="sm" variant="secondary">
          <Link href={editHref}>
            <UiIcon name="edit" size={14} />
            {t("descriptionAction")}
          </Link>
        </Button>
        <GrowFactButton
          action={factAction}
          characterId={characterId}
          fallbackFocusRef={fallbackFocusRef}
        />
        {noteAction}
        <Button onClick={onAddRelationship} size="sm" variant="secondary">
          <UiIcon name="plus" size={14} />
          {t("relationshipAction")}
        </Button>
        {impressionAction}
      </div>
    </FormSection>
  );
}

function GrowCreateFactButton(options: CharacterFactCreateDialogOptions) {
  const t = useTranslations("characters.page.hub.grow");
  const createDialog = useCharacterFactCreateDialog(options);

  return (
    <>
      <Button
        onClick={(event) => createDialog.open(event.currentTarget)}
        size="sm"
        variant="secondary"
      >
        <UiIcon name="plus" size={14} />
        {t("factAction")}
      </Button>
      {createDialog.dialog}
    </>
  );
}

function GrowFactButton({
  action,
  characterId,
  fallbackFocusRef,
}: {
  action: GrowFactAction;
  characterId: string;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
}) {
  switch (action.kind) {
    case "create":
      return (
        <GrowCreateFactButton
          books={action.books}
          characterId={characterId}
          fallbackFocusRef={fallbackFocusRef}
          onShowBookRecords={action.onShowBookRecords}
        />
      );
    case "none":
      return null;
    default:
      return assertNever(action);
  }
}
