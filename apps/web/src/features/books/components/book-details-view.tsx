"use client";

import type { BookDetailsView as BookDetailsViewData } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { useTranslations } from "next-intl";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import type { PageTabsItem } from "@/components/page-tabs";

import { PageTabs, PageTabsPanel } from "@/components/page-tabs";
import { Badge } from "@/components/ui/badge";
import {
  BookCharactersPanel,
  BookContextGate,
  requiresBookContextConsent,
  toCharacterBookContext,
  useBookCharacterSummary,
} from "@/features/characters";
import { BookNotesTab } from "@/features/notes";
import { BookQuotesTab } from "@/features/quotes";
import { BookTimelineBlock, useTimelineSummary } from "@/features/timeline";
import { useBookTabScrollMemory } from "@/hooks/use-book-tab-scroll-anchor";

import { BookDetailsAbout } from "./book-details-about";
import { BookDetailsEdition } from "./book-details-edition";
import { BookDetailsHero } from "./book-details-hero";
import { BookDetailsKeyFacts } from "./book-details-key-facts";
import { BookDetailsSeriesSequence } from "./book-details-series-sequence";
import { BookDetailsSidebar } from "./book-details-sidebar";
import { ReadingHistoryTab } from "./reading-history/reading-history-tab";
import { ReadingProgressBlock } from "./reading-progress/reading-progress-block";

type BookDetailsViewProps = {
  book: BookDetailsViewData;
  titleRef?: Ref<HTMLHeadingElement>;
};

const DETAIL_TABS = ["overview", "notes", "quotes", "history", "characters", "timeline"] as const;

type DetailTab = (typeof DETAIL_TABS)[number];

const tabParser = parseAsStringLiteral(DETAIL_TABS).withDefault("overview");

export function BookDetailsView({ book, titleRef }: BookDetailsViewProps) {
  const t = useTranslations("books.details");
  const tCharacters = useTranslations("characters");
  const tNotes = useTranslations("notes");
  const tQuotes = useTranslations("quotes");
  const [tab, setTab] = useQueryState("tab", tabParser);
  const storyLocked = requiresBookContextConsent(book);
  const charactersSummary = useBookCharacterSummary(book.id, toCharacterBookContext(book), {
    enabled: !storyLocked,
  });
  const notesScrollMemory = useBookTabScrollMemory(book.id);
  const quotesScrollMemory = useBookTabScrollMemory(book.id);

  function changeTab(nextTab: DetailTab) {
    if (tab === "notes" && nextTab !== "notes") notesScrollMemory.capture();
    if (tab === "quotes" && nextTab !== "quotes") quotesScrollMemory.capture();
    void setTab(nextTab);
  }

  const items: PageTabsItem[] = [
    { label: t("reading.tabOverview"), value: "overview" },
    {
      badge: storyLocked ? undefined : tabCountBadge(book.notesCount),
      label: tNotes("bookTab.tab"),
      value: "notes",
    },
    {
      badge: storyLocked ? undefined : tabCountBadge(book.quotesCount),
      label: tQuotes("bookTab.tab"),
      value: "quotes",
    },
    { label: t("readingHistory.tab"), value: "history" },
    {
      badge: storyLocked
        ? undefined
        : tabCountBadge(charactersSummary.data?.totalVisibleCharacters),
      label: tCharacters("tab"),
      value: "characters",
    },
    {
      badge: storyLocked ? undefined : <TimelineTabBadge bookId={book.id} />,
      label: t("timeline.tab"),
      value: "timeline",
    },
  ];

  return (
    <div className="grid gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-2 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8">
      <div className="flex min-w-0 flex-col gap-6">
        <BookDetailsHero book={book} titleRef={titleRef} />
        <BookDetailsKeyFacts book={book} className="lg:hidden" />
        <BookDetailsSeriesSequence book={book} />

        <PageTabs
          items={items}
          onValueChange={(value) => changeTab(toDetailTab(value))}
          value={tab}
        >
          <PageTabsPanel className="flex flex-col gap-6" value="overview">
            <BookDetailsAbout book={book} />
            <ReadingProgressBlock book={book} onViewFullHistory={() => changeTab("history")} />
            <BookDetailsEdition book={book} />
          </PageTabsPanel>
          <PageTabsPanel value="notes">
            <BookContextGate book={book} illustration="empty-notes" key={book.id}>
              <BookNotesTab book={book} scrollMemory={notesScrollMemory} />
            </BookContextGate>
          </PageTabsPanel>
          <PageTabsPanel value="quotes">
            <BookContextGate book={book} illustration="empty-quotes" key={book.id}>
              <BookQuotesTab book={book} scrollMemory={quotesScrollMemory} />
            </BookContextGate>
          </PageTabsPanel>
          <PageTabsPanel value="history">
            <ReadingHistoryTab book={book} isActive={tab === "history"} key={book.id} />
          </PageTabsPanel>
          <PageTabsPanel value="characters">
            <BookCharactersPanel book={book} key={book.id} />
          </PageTabsPanel>
          <PageTabsPanel value="timeline">
            <BookContextGate book={book} illustration="empty-series" key={book.id}>
              <BookTimelineBlock book={book} />
            </BookContextGate>
          </PageTabsPanel>
        </PageTabs>
      </div>

      <BookDetailsSidebar book={book} />
    </div>
  );
}

function tabCountBadge(count: number | undefined): ReactNode {
  if (count === undefined || count <= 0) return undefined;

  return (
    <>
      <span className="sr-only">, </span>
      <Badge className="ml-1.5" variant="secondary">
        {count}
      </Badge>
    </>
  );
}

function TimelineTabBadge({ bookId }: { bookId: string }) {
  const summaryQuery = useTimelineSummary(bookId);

  return tabCountBadge(summaryQuery.data?.totalEvents);
}

function toDetailTab(value: string): DetailTab {
  return DETAIL_TABS.find((detailTab) => detailTab === value) ?? "overview";
}
