"use client";

import type { Nullable, RelationshipCategory, RelationshipCategoryCounts } from "@app/shared";
import type { RefObject } from "react";

import { RelationshipCategorySchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useEffectEvent, useLayoutEffect, useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { CharacterRelationshipSummaryQuery } from "../api/use-character-relationship-summary";

import { useRelationshipLabels } from "../model/use-relationship-labels";
import { useRelationshipListLink } from "../model/use-relationship-list-link";
import { GRAPH_PERSON_TONES } from "./workspace/graph-person-tones";

const SUMMARY_SKELETON_ROWS = 3;

type CharacterRelationshipSummaryProps = {
  fallbackFocusRef?: RefObject<Nullable<HTMLElement>>;
  onCreate: () => void;
  onOpenList: () => void;
  summary: CharacterRelationshipSummaryQuery;
};

export function CharacterRelationshipSummary({
  fallbackFocusRef,
  onCreate,
  onOpenList,
  summary,
}: CharacterRelationshipSummaryProps) {
  const t = useTranslations("relationships");
  const openRelationshipList = useRelationshipListLink();

  function openList(category: Nullable<RelationshipCategory>) {
    openRelationshipList(category);
    onOpenList();
  }

  if (summary.isPending) {
    return (
      <div aria-busy className="flex flex-col gap-2.5" role="status">
        <span className="sr-only">{t("list.loading")}</span>
        <Skeleton className="h-4 w-2/3" />
        {Array.from({ length: SUMMARY_SKELETON_ROWS }, (_, index) => (
          <Skeleton className="h-8 w-full" key={index} />
        ))}
      </div>
    );
  }

  if (summary.isError) {
    return (
      <div className="flex flex-col items-start gap-2" role="alert">
        <p className="text-sm text-muted-foreground">{t("summary.error")}</p>
        <Button onClick={() => void summary.refetch()} size="sm" variant="outline">
          <UiIcon name="refresh" size={14} />
          {t("list.error.retry")}
        </Button>
      </div>
    );
  }

  const { categoryCounts, relationshipCount, totalCount } = summary.data;

  if (totalCount === 0) {
    return <SummaryEmpty fallbackFocusRef={fallbackFocusRef} onCreate={onCreate} />;
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-foreground/90">
        {t("groups.summary", { characters: totalCount, relationships: relationshipCount })}
      </p>
      {categoryCounts === null ? null : (
        <SummaryCategoryList counts={categoryCounts} onOpen={openList} />
      )}
      <Button
        className="relative h-auto self-start p-0 after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2"
        onClick={() => openList(null)}
        variant="link"
      >
        {t("summary.all", { count: categoryCounts?.all ?? relationshipCount })}
        <UiIcon
          className="transition-transform group-hover/button:translate-x-0.5 motion-reduce:transition-none"
          name="arrow-right"
          size={14}
        />
      </Button>
    </div>
  );
}

function SummaryCategoryList({
  counts,
  onOpen,
}: {
  counts: RelationshipCategoryCounts;
  onOpen: (category: RelationshipCategory) => void;
}) {
  const t = useTranslations("relationships.summary");
  const labels = useRelationshipLabels();
  const categories = RelationshipCategorySchema.options.filter(
    (category) => counts.byCategory[category] > 0,
  );

  if (categories.length === 0) return null;

  return (
    <ul aria-label={t("categoriesLabel")} className="-mx-2 flex flex-col">
      {categories.map((category) => {
        const tone = GRAPH_PERSON_TONES[category];
        const Icon = tone.icon;
        const count = counts.byCategory[category];
        const label = labels.category(category);

        return (
          <li key={category}>
            <button
              aria-label={t("categoryLabel", { category: label, count })}
              className="group/category flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 lg:min-h-0"
              onClick={() => onOpen(category)}
              type="button"
            >
              <Icon aria-hidden className={cn("size-4 shrink-0", tone.iconColor)} />
              <span className="min-w-0 flex-1 break-words">{label}</span>
              <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums transition-colors group-hover/category:text-foreground">
                {count}
              </span>
              <UiIcon
                className="-ml-1 text-muted-foreground transition group-hover/category:translate-x-0.5 group-hover/category:text-foreground motion-reduce:transition-none"
                name="chevron-right"
                size={14}
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function SummaryEmpty({
  fallbackFocusRef,
  onCreate,
}: Pick<CharacterRelationshipSummaryProps, "fallbackFocusRef" | "onCreate">) {
  const t = useTranslations("relationships");
  const emptyRef = useRef<HTMLDivElement>(null);
  const focusFallbackIfLost = useEffectEvent(() => {
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    fallbackFocusRef?.current?.focus({ preventScroll: true });
  });

  useLayoutEffect(() => {
    const empty = emptyRef.current;
    return () => {
      if (!empty?.contains(document.activeElement)) return;
      requestAnimationFrame(() => focusFallbackIfLost());
    };
  }, []);

  return (
    <div className="flex flex-col items-start gap-3" ref={emptyRef}>
      <p className="text-sm text-muted-foreground">{t("summary.empty")}</p>
      <Button onClick={onCreate} size="sm" variant="secondary">
        <UiIcon name="plus" size={14} />
        {t("toolbar.create")}
      </Button>
    </div>
  );
}
