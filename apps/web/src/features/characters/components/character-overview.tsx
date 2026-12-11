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

import type { CharacterFactsScope } from "../api/character-keys";

import { type CharacterFactsSummary, factsTotalOf } from "../api/character-facts-summary";
import { heroDescriptionOf } from "../model/character-hero-description";
import { type CharacterRevealControl, isFieldHidden } from "../model/character-spoiler";
import { CharacterAliasCard, hasAliases } from "./character-alias-card";
import { CharacterAboutSection, hasBookAbout, hasBookImpression } from "./character-book-section";
import { CharacterFormsSection } from "./character-forms-section";
import { CharacterImpressionSection } from "./character-impression-section";
import { CharacterFactsNoBook, CharacterRecentFacts } from "./character-recent-facts";
import { useCharacterFactCreateDialog } from "./use-character-fact-create-dialog";
import { useCharacterImpressionDialog } from "./use-character-impression-dialog";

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
  appearance: BookCharacterView | undefined;
  character: CharacterDetailsView;
  editHref: string;
  facts: CharacterFactsSummary;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  inlineRail: Nullable<CharacterRailBlocks>;
  notes: CharacterOverviewNotes;
  onAddRelationship: () => void;
  onChooseBook: Nullable<() => void>;
  onOpenAllFacts: () => void;
  relationshipTotal: Nullable<number>;
  reveal: CharacterRevealControl;
};

type GrowActionsProps = {
  editHref: string;
  factAction: GrowFactAction;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  impression: Nullable<GrowImpressionScope>;
  noteAction: ReactNode;
  onAddRelationship: () => void;
};

type GrowFactAction =
  | { kind: "chooseBook"; onChooseBook: () => void }
  | { kind: "create"; scope: CharacterFactsScope }
  | { kind: "none" };

type GrowImpressionScope = {
  appearance: BookCharacterView;
  character: CharacterDetailsView;
  reveal: CharacterRevealControl;
};

export function CharacterOverview({
  appearance,
  character,
  editHref,
  facts,
  fallbackFocusRef,
  inlineRail,
  notes,
  onAddRelationship,
  onChooseBook,
  onOpenAllFacts,
  relationshipTotal,
  reveal,
}: CharacterOverviewProps) {
  const showsBookDescription =
    heroDescriptionOf({
      appearance,
      character,
      isBookDescriptionRevealed: reveal.isRevealed("description"),
    })?.kind !== "book";
  const hasProfileText =
    (character.neutralDescription?.trim() ?? "").length > 0 ||
    (appearance !== undefined &&
      (hasBookAbout(appearance, true) || hasBookImpression(appearance))) ||
    hasAliases({ appearance, character }) ||
    character.forms.length > 0 ||
    isFieldHidden(character.hiddenFields, "forms");
  const hasNoFacts = facts.kind === "global" || factsTotalOf(facts) === 0;
  const isMinimal = !hasProfileText && hasNoFacts && relationshipTotal === 0 && notes.total === 0;

  const growActions = isMinimal ? (
    <GrowActions
      editHref={editHref}
      factAction={toGrowFactAction({ facts, onChooseBook })}
      fallbackFocusRef={fallbackFocusRef}
      impression={appearance === undefined ? null : { appearance, character, reveal }}
      noteAction={notes.addAction}
      onAddRelationship={onAddRelationship}
    />
  ) : null;
  const about =
    appearance === undefined ? null : (
      <CharacterAboutSection
        appearance={appearance}
        reveal={reveal}
        showsBookDescription={showsBookDescription}
      />
    );
  const otherNames = (
    <>
      <CharacterAliasCard appearance={appearance} character={character} reveal={reveal} />
      <CharacterFormsSection character={character} reveal={reveal} />
    </>
  );
  const recentFacts = isMinimal ? null : facts.kind === "global" ? (
    <CharacterFactsNoBook onChooseBook={onChooseBook} />
  ) : (
    <CharacterRecentFacts facts={facts.facts} onOpenAll={onOpenAllFacts} scope={facts.scope} />
  );
  const impressions =
    appearance === undefined || isMinimal ? null : (
      <CharacterImpressionSection
        appearance={appearance}
        character={character}
        fallbackFocusRef={fallbackFocusRef}
        reveal={reveal}
      />
    );

  const recentNotes = isMinimal ? null : notes.recent;
  const blocks: [string, ReactNode][] =
    inlineRail === null
      ? [
          ["grow", growActions],
          ["about", about],
          ["other-names", otherNames],
          ["recent-facts", recentFacts],
          ["impressions", impressions],
          ["recent-notes", recentNotes],
        ]
      : [
          ["about", about],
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
  editHref,
  factAction,
  fallbackFocusRef,
  impression,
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
        <GrowFactButton action={factAction} fallbackFocusRef={fallbackFocusRef} />
        {noteAction}
        <Button onClick={onAddRelationship} size="sm" variant="secondary">
          <UiIcon name="plus" size={14} />
          {t("relationshipAction")}
        </Button>
        {impression === null ? null : (
          <GrowImpressionButton {...impression} fallbackFocusRef={fallbackFocusRef} />
        )}
      </div>
    </FormSection>
  );
}

function GrowCreateFactButton({
  fallbackFocusRef,
  scope,
}: {
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  scope: CharacterFactsScope;
}) {
  const t = useTranslations("characters.page.hub.grow");
  const createDialog = useCharacterFactCreateDialog(scope, fallbackFocusRef);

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
  fallbackFocusRef,
}: {
  action: GrowFactAction;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
}) {
  const t = useTranslations("characters.page.hub.grow");

  switch (action.kind) {
    case "chooseBook":
      return (
        <Button onClick={action.onChooseBook} size="sm" variant="secondary">
          <UiIcon name="book" size={14} />
          {t("chooseBookAction")}
        </Button>
      );
    case "create":
      return <GrowCreateFactButton fallbackFocusRef={fallbackFocusRef} scope={action.scope} />;
    case "none":
      return null;
    default:
      return assertNever(action);
  }
}

function GrowImpressionButton({
  appearance,
  character,
  fallbackFocusRef,
  reveal,
}: GrowImpressionScope & { fallbackFocusRef: RefObject<Nullable<HTMLElement>> }) {
  const t = useTranslations("characters.page.hub.impressions");
  const impressionDialog = useCharacterImpressionDialog({
    appearance,
    character,
    focusFallback: () => fallbackFocusRef.current?.focus({ preventScroll: true }),
    reveal,
  });

  return (
    <>
      <Button
        onClick={(event) => impressionDialog.open(event.currentTarget)}
        size="sm"
        variant="secondary"
      >
        <UiIcon name="plus" size={14} />
        {t("add")}
      </Button>
      {impressionDialog.dialog}
    </>
  );
}

function toGrowFactAction({
  facts,
  onChooseBook,
}: {
  facts: CharacterFactsSummary;
  onChooseBook: Nullable<() => void>;
}): GrowFactAction {
  if (facts.kind === "book") return { kind: "create", scope: facts.scope };
  return onChooseBook === null ? { kind: "none" } : { kind: "chooseBook", onChooseBook };
}
