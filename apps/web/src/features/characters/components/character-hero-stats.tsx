"use client";

import type { Nullable } from "@app/shared";
import type { LucideIcon } from "lucide-react";

import { BookOpen, Network, NotebookPen, StickyNote, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import type { CharacterRelationshipSummaryQuery } from "@/features/character-relationships";

import { TooltipHint } from "@/components/tooltip-hint";
import { cn } from "@/lib/utils";

import { type CharacterFactsSummary, factsTotalOf } from "../api/character-facts-summary";

type CharacterHeroStatsProps = {
  appearancesCount: number;
  facts: CharacterFactsSummary;
  notes: HeroNotesStat;
  onOpenAppearances: () => void;
  onOpenFacts: Nullable<() => void>;
  onOpenRelationships: () => void;
  relationships: CharacterRelationshipSummaryQuery;
};

type HeroNotesStat = {
  count: Nullable<number>;
  onOpen: Nullable<() => void>;
};

type HeroStat = {
  hint: string;
  icon: LucideIcon;
  key: string;
  label: string;
  onSelect: Nullable<() => void>;
  value: Nullable<number>;
};

const HERO_STAT = {
  itemClassName:
    "flex w-full min-w-0 flex-col items-start gap-1 rounded-lg px-2.5 py-1.5 text-left",
  unknownValue: "—",
} as const;

export function CharacterHeroStats({
  appearancesCount,
  facts,
  notes,
  onOpenAppearances,
  onOpenFacts,
  onOpenRelationships,
  relationships,
}: CharacterHeroStatsProps) {
  const t = useTranslations("characters.page.hub.stats");
  const tFacts = useTranslations("characters.facts");
  const factsTotal = factsTotalOf(facts);
  const charactersTotal = relationships.data?.totalCount ?? null;
  const relationshipsTotal = relationships.data?.relationshipCount ?? null;
  const isBookContext = facts.kind === "book";

  const stats: HeroStat[] = [
    {
      hint: t("hints.books"),
      icon: BookOpen,
      key: "books",
      label: t("books", { count: appearancesCount }),
      onSelect: appearancesCount === 0 ? null : onOpenAppearances,
      value: appearancesCount,
    },
    {
      hint: isBookContext
        ? t("hints.facts")
        : onOpenFacts === null
          ? tFacts("noAppearances.title")
          : t("hints.factsChooseBook"),
      icon: NotebookPen,
      key: "facts",
      label: factsTotal === null ? t("unknown.facts") : t("facts", { count: factsTotal }),
      onSelect: onOpenFacts,
      value: factsTotal,
    },
    {
      hint: isBookContext ? t("hints.characters") : t("hints.charactersGlobal"),
      icon: Users,
      key: "characters",
      label:
        charactersTotal === null
          ? t("unknown.characters")
          : t("characters", { count: charactersTotal }),
      onSelect: onOpenRelationships,
      value: charactersTotal,
    },
    {
      hint: isBookContext ? t("hints.relationships") : t("hints.relationshipsGlobal"),
      icon: Network,
      key: "relationships",
      label:
        relationshipsTotal === null
          ? t("unknown.relationships")
          : t("relationships", { count: relationshipsTotal }),
      onSelect: onOpenRelationships,
      value: relationshipsTotal,
    },
    {
      hint: t("hints.notes"),
      icon: StickyNote,
      key: "notes",
      label: notes.count === null ? t("unknown.notes") : t("notes", { count: notes.count }),
      onSelect: notes.onOpen,
      value: notes.count,
    },
  ];

  return (
    <div className="@container">
      <ul
        aria-label={t("label")}
        className="-mx-2.5 grid grid-cols-2 gap-x-1 gap-y-0.5 @lg:grid-cols-5 @lg:gap-0"
      >
        {stats.map((stat) => (
          <li
            className="flex min-w-0 border-border @lg:not-first:border-l @lg:not-first:pl-1"
            key={stat.key}
          >
            <HeroStatItem stat={stat} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function HeroStatItem({ stat }: { stat: HeroStat }) {
  const hintId = useId();
  const Icon = stat.icon;
  const content = (
    <>
      <span className="flex items-center gap-1.5">
        <Icon aria-hidden className="size-4.5 shrink-0 text-brand" />
        <span className="font-heading text-2xl leading-none font-semibold text-ink tabular-nums">
          {stat.value ?? HERO_STAT.unknownValue}
        </span>
      </span>
      <span className="sr-only"> </span>
      <span className="text-xs leading-snug break-words text-muted-foreground transition-colors group-hover/stat:text-foreground">
        {stat.label}
      </span>
    </>
  );

  if (stat.onSelect === null) {
    return (
      <p className={HERO_STAT.itemClassName}>
        {content}
        <span className="sr-only">. {stat.hint}</span>
      </p>
    );
  }

  return (
    <>
      <TooltipHint label={stat.hint}>
        <button
          aria-describedby={hintId}
          className={cn(
            HERO_STAT.itemClassName,
            "group/stat cursor-pointer transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
          )}
          onClick={stat.onSelect}
          type="button"
        >
          {content}
        </button>
      </TooltipHint>
      <span hidden id={hintId}>
        {stat.hint}
      </span>
    </>
  );
}
