"use client";

import type { BookCharacterView, CharacterDetailsView } from "@app/shared";
import type { LucideIcon } from "lucide-react";

import { Dna, Shapes, Speech, VenusAndMars } from "lucide-react";
import { useTranslations } from "next-intl";

import { Separator } from "@/components/ui/separator";
import { useSpeciesLabel } from "@/features/species";

import type { CharacterRevealControl } from "../model/character-spoiler";

import {
  BookBasicsFields,
  BookFirstAppearancePosition,
  BookNarratorField,
  hasBookBasics,
  hasFirstAppearancePosition,
  hasNarrator,
} from "./character-book-section";
import { CharacterRailCard } from "./character-rail-card";

type ProfileFact = {
  icon: LucideIcon;
  key: string;
  label: string;
  value: string;
};

type QuickInfoProps = {
  appearance: BookCharacterView | undefined;
  character: CharacterDetailsView;
  reveal: CharacterRevealControl;
};

const UNKNOWN_VALUE = "unknown";

export function CharacterQuickInfoCard({ appearance, character, reveal }: QuickInfoProps) {
  const t = useTranslations("characters.page");
  const tEdit = useTranslations("characters.edit");
  const facts = useGlobalProfileFacts(character);
  const bookInfo = appearance === undefined ? null : toBookQuickInfo(appearance);
  const hasBookInfo =
    bookInfo !== null && (bookInfo.basics || bookInfo.firstAppearance || bookInfo.narrator);

  if (facts.length === 0 && !hasBookInfo) return null;

  return (
    <CharacterRailCard title={t("hub.quickInfo")}>
      {facts.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          {hasBookInfo ? (
            <h3 className="text-sm font-semibold text-ink">{tEdit("basicsGlobalGroup")}</h3>
          ) : null}
          <ProfileFactList facts={facts} />
        </div>
      )}
      {appearance === undefined || bookInfo === null || !hasBookInfo ? null : (
        <>
          {facts.length === 0 ? null : <Separator />}
          <div className="flex flex-col gap-4">
            <h3 className="text-sm font-semibold text-ink">{tEdit("basicsBookGroup")}</h3>
            {bookInfo.basics ? <BookBasicsFields appearance={appearance} reveal={reveal} /> : null}
            {bookInfo.firstAppearance ? (
              <BookFirstAppearancePosition appearance={appearance} />
            ) : null}
            {bookInfo.narrator ? (
              <BookNarratorField appearance={appearance} reveal={reveal} />
            ) : null}
          </div>
        </>
      )}
    </CharacterRailCard>
  );
}

export function useGlobalProfileFacts(character: CharacterDetailsView): ProfileFact[] {
  const t = useTranslations("characters.page");
  const tEntity = useTranslations("characters.entityKind");
  const tGender = useTranslations("characters.gender");
  const speciesLabel = useSpeciesLabel();

  const pronouns = character.pronouns?.trim() ?? "";
  const species = speciesLabel(character.species);
  const facts: ProfileFact[] = [];

  if (character.entityKind !== UNKNOWN_VALUE) {
    facts.push({
      icon: Shapes,
      key: "entityKind",
      label: t("entityKind"),
      value: tEntity(character.entityKind),
    });
  }
  if (character.gender !== UNKNOWN_VALUE) {
    facts.push({
      icon: VenusAndMars,
      key: "gender",
      label: t("gender"),
      value:
        character.gender === "custom"
          ? (character.customGender ?? tGender("custom"))
          : tGender(character.gender),
    });
  }
  if (pronouns.length > 0) {
    facts.push({ icon: Speech, key: "pronouns", label: t("pronouns"), value: pronouns });
  }
  if (species !== null) {
    facts.push({ icon: Dna, key: "species", label: t("species"), value: species });
  }
  return facts;
}

function ProfileFactList({ facts }: { facts: readonly ProfileFact[] }) {
  return (
    <dl className="flex flex-col">
      {facts.map(({ icon: Icon, key, label, value }) => (
        <div
          className="flex items-start justify-between gap-4 border-b border-border/70 py-2 first:pt-0 last:border-0 last:pb-0"
          key={key}
        >
          <dt className="flex shrink-0 items-center gap-1.5 text-xs leading-5 text-muted-foreground">
            <Icon aria-hidden className="size-3.5 shrink-0" />
            {label}
          </dt>
          <dd className="min-w-0 text-right text-sm font-medium break-words text-foreground/90">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function toBookQuickInfo(appearance: BookCharacterView) {
  return {
    basics: hasBookBasics(appearance),
    firstAppearance: hasFirstAppearancePosition(appearance),
    narrator: hasNarrator(appearance),
  };
}
