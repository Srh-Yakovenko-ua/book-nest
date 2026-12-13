"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { UiIcon, type UiIconName } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FormSection } from "@/features/books";
import { assertNever } from "@/lib/assert-never";

import type { CharacterExploreSummaryQuery } from "../model/character-explore-state";
import type { CharacterScopedTab } from "../model/character-routes";
import type { CharacterExploreRegionProps } from "./character-explore-region";

import { bookContentTotalOf } from "../model/character-content-total";
import { bookExploreStateOf } from "../model/character-explore-state";
import { CHARACTER_SCOPED_TABS } from "../model/character-routes";
import { CharacterExploreRegion } from "./character-explore-region";

const CONTENT_ICONS = {
  facts: "note",
  notes: "file-text",
  relationships: "users-round",
} as const satisfies Record<CharacterScopedTab, UiIconName>;

type CharacterBookExploreProps = {
  bookId: string;
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onOpenBookContent: (content: { bookId: string; tab: CharacterScopedTab }) => void;
  summary: CharacterExploreSummaryQuery;
};

export function CharacterBookExplore({
  bookId,
  fallbackFocusRef,
  onOpenBookContent,
  summary,
}: CharacterBookExploreProps) {
  const t = useTranslations("characters.page.hub.books.explore");
  const tTabs = useTranslations("characters.facts.tabs");
  const state = bookExploreStateOf({ bookId, query: summary });

  switch (state.kind) {
    case "error":
      return <BookExploreSection fallbackFocusRef={fallbackFocusRef} onRetry={state.onRetry} />;
    case "pending":
      return (
        <BookExploreSection fallbackFocusRef={fallbackFocusRef}>
          <BookExploreSkeleton />
        </BookExploreSection>
      );
    case "ready": {
      const contents = CHARACTER_SCOPED_TABS.flatMap((tab) => {
        const count = bookContentTotalOf({ book: state.value, tab });
        return count > 0 ? [{ count, tab }] : [];
      });

      if (contents.length === 0) return null;

      return (
        <BookExploreSection fallbackFocusRef={fallbackFocusRef}>
          <div className="flex flex-wrap gap-2">
            {contents.map(({ count, tab }) => (
              <Button
                aria-label={t(tab, { count })}
                key={tab}
                onClick={() => onOpenBookContent({ bookId, tab })}
                size="lg"
                variant="secondary"
              >
                <UiIcon className="text-icon" name={CONTENT_ICONS[tab]} size={16} />
                {tTabs(tab)}
                <Badge className="tabular-nums" variant="secondary">
                  {count}
                </Badge>
                <UiIcon name="chevron-right" size={14} />
              </Button>
            ))}
          </div>
        </BookExploreSection>
      );
    }
    default:
      return assertNever(state);
  }
}

function BookExploreSection(props: CharacterExploreRegionProps) {
  const t = useTranslations("characters.page.hub.books.explore");

  return (
    <FormSection icon="sparkles" title={t("title")}>
      <CharacterExploreRegion {...props} />
    </FormSection>
  );
}

function BookExploreSkeleton() {
  const t = useTranslations("common");

  return (
    <div aria-busy className="flex flex-wrap gap-2" role="status">
      <span className="sr-only">{t("loading")}</span>
      {CHARACTER_SCOPED_TABS.map((tab) => (
        <Skeleton className="h-9 w-28 rounded-lg" key={tab} />
      ))}
    </div>
  );
}
