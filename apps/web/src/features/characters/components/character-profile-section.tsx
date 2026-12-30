"use client";

import type { CharacterDetailsView } from "@app/shared";
import type { LucideIcon } from "lucide-react";

import { Dna, Shapes, Speech, VenusAndMars } from "lucide-react";
import { useTranslations } from "next-intl";

import { useSpeciesLabel } from "@/features/species";

import { CharacterRailCard } from "./character-rail-card";

type ProfileFact = {
  icon: LucideIcon;
  key: string;
  label: string;
  value: string;
};

type QuickInfoProps = {
  character: CharacterDetailsView;
};

const UNKNOWN_VALUE = "unknown";

export function CharacterQuickInfoCard({ character }: QuickInfoProps) {
  const t = useTranslations("characters.page");
  const facts = useGlobalProfileFacts(character);

  if (facts.length === 0) return null;

  return (
    <CharacterRailCard title={t("hub.quickInfo")}>
      <ProfileFactList facts={facts} />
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
          <dd className="min-w-0 text-right text-sm font-medium break-words text-foreground-soft">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
