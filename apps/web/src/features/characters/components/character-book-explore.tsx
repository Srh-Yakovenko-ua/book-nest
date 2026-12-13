"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { UiIcon, type UiIconName } from "@/components/icons";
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

const BOOK_CONTENT = {
  gridClassName: "grid gap-3 @md:grid-cols-3",
  icons: {
    facts: "note",
    notes: "file-text",
    relationships: "users-round",
  } satisfies Record<CharacterScopedTab, UiIconName>,
} as const;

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
          <ul className={BOOK_CONTENT.gridClassName}>
            {contents.map(({ count, tab }) => (
              <li className="min-w-0" key={tab}>
                <button
                  aria-label={t(tab, { count })}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-border bg-card p-3 text-left transition-colors outline-none hover:border-accent-border hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50"
                  onClick={() => onOpenBookContent({ bookId, tab })}
                  type="button"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground">
                    <UiIcon name={BOOK_CONTENT.icons[tab]} size={18} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-heading text-xl leading-tight font-semibold text-ink tabular-nums">
                      {count}
                    </span>
                    <span className="truncate text-sm text-muted-foreground">{tTabs(tab)}</span>
                  </span>
                  <UiIcon
                    className="shrink-0 text-muted-foreground"
                    name="chevron-right"
                    size={16}
                  />
                </button>
              </li>
            ))}
          </ul>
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
    <FormSection className="@container" icon="sparkles" title={t("title")}>
      <CharacterExploreRegion {...props} />
    </FormSection>
  );
}

function BookExploreSkeleton() {
  const t = useTranslations("common");

  return (
    <div aria-busy className={BOOK_CONTENT.gridClassName} role="status">
      <span className="sr-only">{t("loading")}</span>
      {CHARACTER_SCOPED_TABS.map((tab) => (
        <Skeleton className="h-16 rounded-lg" key={tab} />
      ))}
    </div>
  );
}
