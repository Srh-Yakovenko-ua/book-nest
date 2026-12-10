"use client";

import type { CharacterFactView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FormSection } from "@/features/books";
import { useReleaseOrphanedHistorySentinel } from "@/hooks/use-close-guard";

import type { CharacterFactsQuery } from "../api/character-facts-summary";
import type { CharacterFactsScope } from "../api/character-keys";

import { CharacterFactFullViewDialog } from "./character-fact-full-view-dialog";
import { CharacterFactLocation } from "./character-fact-location";
import { useCharacterFactCreateDialog } from "./use-character-fact-create-dialog";

const RECENT_FACTS = {
  limit: 3,
  skeletonCount: 2,
} as const;

type CharacterFactsNoBookProps = {
  onChooseBook: Nullable<() => void>;
};

type CharacterRecentFactsProps = {
  facts: CharacterFactsQuery;
  onOpenAll: () => void;
  scope: CharacterFactsScope;
};

type FactView = {
  fact: CharacterFactView;
  open: boolean;
};

export function CharacterFactsNoBook({ onChooseBook }: CharacterFactsNoBookProps) {
  const t = useTranslations("characters.facts");
  const tHub = useTranslations("characters.page.hub.recentFacts");

  return (
    <FormSection icon="note" title={tHub("title")}>
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">
          {onChooseBook === null ? t("noAppearances.description") : t("noBook.description")}
        </p>
        {onChooseBook === null ? null : (
          <Button onClick={onChooseBook} size="sm" variant="secondary">
            <UiIcon name="book" size={14} />
            {t("noBook.action")}
          </Button>
        )}
      </div>
    </FormSection>
  );
}

export function CharacterRecentFacts({ facts, onOpenAll, scope }: CharacterRecentFactsProps) {
  const t = useTranslations("characters.facts");
  const tHub = useTranslations("characters.page.hub.recentFacts");
  const [factView, setFactView] = useState<Nullable<FactView>>(null);
  const factViewTriggerRef = useRef<Nullable<HTMLElement>>(null);
  const createDialog = useCharacterFactCreateDialog(scope);
  useReleaseOrphanedHistorySentinel();

  const firstPage = facts.data?.pages[0];
  const recent = (firstPage?.items ?? []).slice(0, RECENT_FACTS.limit);
  const totalCount = firstPage?.totalCount ?? 0;

  function openFact(fact: CharacterFactView, trigger: HTMLElement) {
    factViewTriggerRef.current = trigger;
    setFactView({ fact, open: true });
  }

  function closeFact() {
    setFactView((current) => (current === null ? null : { ...current, open: false }));
  }

  return (
    <FormSection
      action={
        totalCount === 0 ? undefined : (
          <Button
            className="relative h-auto p-0 after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2"
            onClick={onOpenAll}
            size="sm"
            variant="link"
          >
            {tHub("all", { count: totalCount })}
          </Button>
        )
      }
      icon="note"
      title={tHub("title")}
    >
      {facts.isPending ? (
        <div aria-busy className="flex flex-col gap-2" role="status">
          <span className="sr-only">{t("loading")}</span>
          {Array.from({ length: RECENT_FACTS.skeletonCount }, (_, index) => (
            <Skeleton className="h-20 w-full rounded-lg" key={index} />
          ))}
        </div>
      ) : facts.isError && firstPage === undefined ? (
        <div className="flex flex-col items-start gap-2" role="alert">
          <p className="text-sm text-muted-foreground">{t("error")}</p>
          <Button onClick={() => void facts.refetch()} size="sm" variant="outline">
            <UiIcon name="refresh" size={14} />
            {tHub("retry")}
          </Button>
        </div>
      ) : recent.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tHub("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {recent.map((fact) => (
            <li
              className="relative flex min-w-0 flex-col gap-1 rounded-lg border border-border p-3 transition-colors hover:border-accent-border"
              key={fact.id}
            >
              <h3 className="min-w-0 text-sm leading-snug font-semibold wrap-anywhere text-ink">
                <button
                  className="w-full cursor-pointer text-left outline-hidden after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                  onClick={(event) => openFact(fact, event.currentTarget)}
                  type="button"
                >
                  <span className="line-clamp-2">{fact.title}</span>
                </button>
              </h3>
              <p className="line-clamp-2 text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-muted-foreground">
                {fact.text}
              </p>
              <CharacterFactLocation chapter={fact.chapter} page={fact.page} />
            </li>
          ))}
        </ul>
      )}

      <Button
        className="self-start"
        onClick={(event) => createDialog.open(event.currentTarget)}
        size="sm"
        variant="secondary"
      >
        <UiIcon name="plus" size={14} />
        {t("add")}
      </Button>

      {factView === null ? null : (
        <CharacterFactFullViewDialog
          fact={factView.fact}
          onOpenChange={(open) => {
            if (!open) closeFact();
          }}
          open={factView.open}
          triggerRef={factViewTriggerRef}
        />
      )}
      {createDialog.dialog}
    </FormSection>
  );
}
