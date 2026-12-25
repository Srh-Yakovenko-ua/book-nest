"use client";

import type { CharacterAggregateFactView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FormSection } from "@/features/books";
import { useReleaseOrphanedHistorySentinel } from "@/hooks/use-close-guard";

import type { CharacterFactsSummary } from "../api/character-facts-summary";
import type { CharacterFactCreateDialogOptions } from "./use-character-fact-create-dialog";

import { CharacterFactFullViewDialog } from "./character-fact-full-view-dialog";
import { CharacterFactLocation } from "./character-fact-location";
import { useCharacterFactCreateDialog } from "./use-character-fact-create-dialog";

const RECENT_FACTS = {
  limit: 3,
  skeletonCount: 2,
} as const;

type CharacterFactsNoBookProps = {
  onOpenBooks: () => void;
};

type CharacterRecentFactsProps = CharacterFactCreateDialogOptions & {
  facts: CharacterFactsSummary;
  onOpenAll: () => void;
};

type FactView = {
  fact: CharacterAggregateFactView;
  open: boolean;
};

export function CharacterFactsNoBook({ onOpenBooks }: CharacterFactsNoBookProps) {
  const t = useTranslations("characters.facts.noAppearances");
  const tHub = useTranslations("characters.page.hub.recentFacts");

  return (
    <FormSection icon="note" title={tHub("title")}>
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">{t("description")}</p>
        <Button onClick={onOpenBooks} size="sm" variant="secondary">
          <UiIcon name="book" size={14} />
          {t("action")}
        </Button>
      </div>
    </FormSection>
  );
}

export function CharacterRecentFacts({
  facts,
  onOpenAll,
  ...createOptions
}: CharacterRecentFactsProps) {
  const t = useTranslations("characters.facts");
  const tHub = useTranslations("characters.page.hub.recentFacts");
  const [factView, setFactView] = useState<Nullable<FactView>>(null);
  const factViewTriggerRef = useRef<Nullable<HTMLElement>>(null);
  const createDialog = useCharacterFactCreateDialog(createOptions);
  useReleaseOrphanedHistorySentinel();

  const firstPage = facts.data?.pages[0];
  const recent = (firstPage?.items ?? []).slice(0, RECENT_FACTS.limit);
  const totalCount = firstPage?.totalCount ?? 0;

  function openFact(fact: CharacterAggregateFactView, trigger: HTMLElement) {
    factViewTriggerRef.current = trigger;
    setFactView({ fact, open: true });
  }

  function closeFact() {
    setFactView((current) => (current === null ? null : { ...current, open: false }));
  }

  return (
    <FormSection
      action={
        <Button
          onClick={(event) => createDialog.open(event.currentTarget)}
          size="sm"
          variant="secondary"
        >
          <UiIcon name="plus" size={14} />
          {t("add")}
        </Button>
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
        <div className="flex flex-col">
          <ul className="flex flex-col divide-y divide-border">
            {recent.map((fact) => (
              <li className="py-1" key={fact.id}>
                <div className="group/fact relative -mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-accent">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <h3 className="min-w-0 font-sans text-base leading-snug font-semibold wrap-anywhere text-ink">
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
                    <CharacterFactLocation
                      book={fact.book}
                      chapter={fact.chapter}
                      page={fact.page}
                    />
                  </div>
                  <UiIcon
                    className="text-muted-foreground transition group-hover/fact:translate-x-0.5 group-hover/fact:text-foreground motion-reduce:transition-none"
                    name="chevron-right"
                    size={16}
                  />
                </div>
              </li>
            ))}
          </ul>
          {totalCount === 0 ? null : (
            <div className="flex justify-center border-t border-border pt-3">
              <Button
                className="relative h-auto p-0 after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2"
                onClick={onOpenAll}
                size="sm"
                variant="link"
              >
                {tHub("all", { count: totalCount })}
                <UiIcon
                  className="transition-transform group-hover/button:translate-x-0.5 motion-reduce:transition-none"
                  name="arrow-right"
                  size={14}
                />
              </Button>
            </div>
          )}
        </div>
      )}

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
