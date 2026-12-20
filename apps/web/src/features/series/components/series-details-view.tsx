"use client";

import type { Nullable, SeriesDetailsView } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { Tabs as TabsPrimitive } from "radix-ui";
import { useEffect, useRef, useState } from "react";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";
import type { PageTabsItem } from "@/components/page-tabs";

import {
  pageTabsDividerClass,
  pageTabsListClass,
  PageTabsPanel,
  pageTabsTriggerClass,
} from "@/components/page-tabs";
import { SeriesNotesBlock } from "@/features/notes";
import { useRouter } from "@/i18n/navigation";
import { classifyMutationError } from "@/lib/api-errors";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";
import { cn } from "@/lib/utils";

import { useDeleteSeries } from "../api/use-delete-series";
import { seriesCatalogArrival } from "../model/series-catalog-arrival";
import { nextAddablePartNumber, suggestedPartNumber } from "../model/series-details-derive";
import { useSeriesDeletionFeedback } from "../model/use-series-deletion-feedback";
import { AddBookToSeriesDialog } from "./add-book-to-series-dialog";
import { DeleteSeriesDialog } from "./delete-series-dialog";
import { EditSeriesDialog } from "./edit-series-dialog";
import { SeriesBooksSummary } from "./series-books-summary";
import { SeriesBooksTab } from "./series-books-tab";
import { SeriesCharactersTab } from "./series-characters-tab";
import { SeriesDetailsAbout } from "./series-details-about";
import { SeriesDetailsHero } from "./series-details-hero";
import { SeriesOrderCheckToggle } from "./series-order-check-toggle";
import { SeriesProgressCard } from "./series-progress-card";
import { SeriesStatsCard } from "./series-stats-card";

type SeriesDetailsViewProps = {
  details: SeriesDetailsView;
  titleRef?: Ref<HTMLHeadingElement>;
};

const DETAIL_TABS = ["books", "about", "notes", "characters"] as const;

type SeriesDetailTab = (typeof DETAIL_TABS)[number];

const tabParser = parseAsStringLiteral(DETAIL_TABS).withDefault("books");

export function SeriesDetailsView({ details, titleRef }: SeriesDetailsViewProps) {
  const t = useTranslations("series.details");
  const tToast = useTranslations("series.toast");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const tabsRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const leavingAfterDeleteRef = useRef(false);
  const addBookOpenerRef = useRef<Nullable<HTMLElement>>(null);
  const [tab, setTab] = useQueryState("tab", tabParser);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addPartNumber, setAddPartNumber] = useState<null | number>(null);

  const deleteSeries = useDeleteSeries(details.id);
  const deletionFeedback = useSeriesDeletionFeedback();
  const [deleteRejected, setDeleteRejected] = useState(false);

  const bookIdsKey = details.books.map((book) => book.id).join("\n");

  useEffect(() => {
    const opener = addBookOpenerRef.current;
    if (opener === null || opener.isConnected || !isFocusLost()) return;
    addBookOpenerRef.current = null;
    focusSelectedTab(tabsRef.current);
  }, [bookIdsKey]);

  const nextPart = nextAddablePartNumber({ books: details.books, totalBooks: details.totalBooks });
  const canAddBook = nextPart !== null;

  const tabItems: PageTabsItem[] = [
    { label: t("tabs.books"), value: "books" },
    { label: t("tabs.about"), value: "about" },
    { label: t("tabs.notes"), value: "notes" },
    { label: t("tabs.characters"), value: "characters" },
  ];

  function openAddBook({
    opener,
    partNumber,
  }: {
    opener: Nullable<HTMLElement>;
    partNumber: Nullable<number>;
  }) {
    addBookOpenerRef.current = opener;
    setAddPartNumber(partNumber);
    setAddOpen(true);
  }

  function openAddBookFromFocused(partNumber: Nullable<number>) {
    openAddBook({ opener: focusedElement(), partNumber });
  }

  function returnFocusAfterAddBook(event: Event) {
    event.preventDefault();
    const opener = addBookOpenerRef.current;
    if (opener !== null && opener.isConnected) {
      opener.focus({ preventScroll: true });
      return;
    }
    focusSelectedTab(tabsRef.current);
  }

  function showAboutTab() {
    void setTab("about");
    tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function returnFocusToMenuTrigger(event: Event) {
    event.preventDefault();
    const trigger = menuTriggerRef.current;
    if (leavingAfterDeleteRef.current || trigger === null || !trigger.isConnected) return;
    trigger.focus({ preventScroll: true });
  }

  function deletePhase(): ConfirmationPhase {
    if (deleteSeries.isPending) return { kind: "pending" };
    if (deleteRejected) return { kind: "error", message: tToast("error") };
    return { kind: "ready" };
  }

  async function confirmDelete() {
    setDeleteRejected(false);
    const session = captureFeedbackSession();
    try {
      const receipt = await deleteSeries.mutateAsync();
      deletionFeedback.announceSeriesDeleted({ name: details.name, receipt, session });
      leavingAfterDeleteRef.current = isFeedbackSessionCurrent(session);
      setDeleteOpen(false);
      if (!leavingAfterDeleteRef.current) return;
      seriesCatalogArrival.requestHeadingFocus();
      router.replace("/series");
    } catch (error) {
      if (classifyMutationError(error).kind === "rejected") {
        setDeleteRejected(true);
        return;
      }
      showUnknownOutcome({
        description: tCommon("outcome.unknownDescription"),
        session,
        title: tCommon("outcome.unknownTitle"),
      });
      setDeleteOpen(false);
    }
  }

  return (
    <div className="grid gap-6 motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-2 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start lg:gap-8">
      <div className="flex min-w-0 flex-col gap-6">
        <SeriesDetailsHero
          canAddBook={canAddBook}
          details={details}
          menuTriggerRef={menuTriggerRef}
          onAddBook={() => openAddBook({ opener: menuTriggerRef.current, partNumber: null })}
          onDelete={() => setDeleteOpen(true)}
          onEdit={() => setEditOpen(true)}
          onReadFullDescription={showAboutTab}
          titleRef={titleRef}
        />

        <div className="details-sidebar-leaf flex flex-col gap-6 lg:hidden">
          <SeriesProgressCard details={details} />
        </div>

        <TabsPrimitive.Root
          className="flex flex-col gap-6"
          onValueChange={(value) => void setTab(toSeriesDetailTab(value))}
          ref={tabsRef}
          value={tab}
        >
          <div className={cn(pageTabsDividerClass, "flex items-end justify-between gap-4")}>
            <TabsPrimitive.List className={cn(pageTabsListClass, "min-w-0 flex-1")}>
              {tabItems.map((item) => (
                <TabsPrimitive.Trigger
                  className={pageTabsTriggerClass}
                  key={item.value}
                  value={item.value}
                >
                  {item.label}
                </TabsPrimitive.Trigger>
              ))}
            </TabsPrimitive.List>

            {tab === "books" && details.books.length > 0 ? (
              <div className="shrink-0 pb-2.5">
                <SeriesBooksSummary details={details} />
              </div>
            ) : null}
          </div>

          <PageTabsPanel className="flex flex-col gap-5" value="books">
            <SeriesBooksTab details={details} onAddBook={openAddBookFromFocused} />
          </PageTabsPanel>
          <PageTabsPanel className="flex flex-col gap-6" value="about">
            <SeriesDetailsAbout details={details} />
          </PageTabsPanel>
          <PageTabsPanel className="flex flex-col gap-6" value="notes">
            <SeriesNotesBlock details={details} />
          </PageTabsPanel>
          <PageTabsPanel value="characters">
            <SeriesCharactersTab
              details={details}
              key={details.id}
              onAddBook={() => openAddBookFromFocused(null)}
            />
          </PageTabsPanel>
        </TabsPrimitive.Root>

        <div className="details-sidebar-leaf flex flex-col gap-6 lg:hidden">
          <SeriesStatsCard stats={details.stats} totalBooks={details.totalBooks} />
          <SeriesOrderCheckToggle seriesId={details.id} />
        </div>
      </div>

      <aside className="details-sidebar-leaf hidden flex-col gap-6 lg:flex">
        <SeriesProgressCard details={details} />
        <SeriesStatsCard stats={details.stats} totalBooks={details.totalBooks} />
        <SeriesOrderCheckToggle seriesId={details.id} />
      </aside>

      <EditSeriesDialog
        onCloseAutoFocus={returnFocusToMenuTrigger}
        onOpenChange={setEditOpen}
        open={editOpen}
        series={details}
      />
      <DeleteSeriesDialog
        booksCount={details.booksInSeries}
        onCloseAutoFocus={returnFocusToMenuTrigger}
        onConfirm={confirmDelete}
        onOpenChange={(open) => {
          if (open || deleteSeries.isPending) return;
          setDeleteRejected(false);
          setDeleteOpen(false);
        }}
        open={deleteOpen}
        phase={deletePhase()}
        seriesName={details.name}
      />
      <AddBookToSeriesDialog
        defaultPartNumber={addPartNumber ?? nextPart ?? suggestedPartNumber(details.books)}
        onCloseAutoFocus={returnFocusAfterAddBook}
        onOpenChange={setAddOpen}
        open={addOpen}
        seriesId={details.id}
      />
    </div>
  );
}

function focusedElement(): Nullable<HTMLElement> {
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

function focusSelectedTab(tabs: Nullable<HTMLElement>) {
  const selectedTab = tabs?.querySelector("[role='tab'][aria-selected='true']");
  if (selectedTab instanceof HTMLElement) selectedTab.focus({ preventScroll: true });
}

function isFocusLost() {
  return document.activeElement === null || document.activeElement === document.body;
}

function toSeriesDetailTab(value: string): SeriesDetailTab {
  return DETAIL_TABS.find((tab) => tab === value) ?? "books";
}
