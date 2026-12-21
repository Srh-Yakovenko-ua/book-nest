"use client";

import type {
  BookView,
  Nullable,
  TimelineEventType,
  TimelineEventView,
  TimelineImportance,
  TimelineView,
} from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import type { EmptyReason } from "@/lib/content-state";

import { UiIcon } from "@/components/icons";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { RefreshingRegion } from "@/components/refreshing-region";
import { Button } from "@/components/ui/button";
import { useBook } from "@/features/books/api/use-book";
import { assertNever } from "@/lib/assert-never";
import {
  countEvidence,
  resolveContentState,
  retryFailedQueries,
  toContentRequest,
} from "@/lib/content-state";

import type { TimelineEditorGuard } from "../model/editor-target-guard";
import type {
  TimelineBulkReveal,
  TimelineGuardScope,
  TimelineRevealGrants,
} from "../model/event-guard";
import type { TimelineFilteredEmptyKind } from "../model/timeline-empty-state";
import type { TimelineEventsFilterState } from "../model/timeline-events-query";
import type { TimelineProjection } from "../model/timeline-projection";
import type { TimelineViewMode } from "../model/timeline-view-mode";
import type { EventRevealHandlers } from "./event-reveal-controls";
import type { TimelineBulkRevealControl } from "./reading-position-controls";

import { useBookTimelines } from "../api/use-book-timelines";
import { useTimelineEvents } from "../api/use-timeline-events";
import { useTimelineOverview } from "../api/use-timeline-overview";
import { useTimelineSummary } from "../api/use-timeline-summary";
import {
  eventGuardReason,
  grantEventReveal,
  NO_REVEAL_GRANTS,
  revokeEventReveals,
} from "../model/event-guard";
import { eventMoveTargets } from "../model/event-move-targets";
import { resolveTimelineEmptyState } from "../model/timeline-empty-state";
import {
  createFilterState,
  eventCriteriaOf,
  normalizeSortForMode,
  sortForModeChange,
} from "../model/timeline-events-query";
import { hasHiddenLineMetadata, useTimelineLineLabel } from "../model/timeline-line-label";
import { readerProgressOf } from "../model/timeline-projection";
import { timelineReorderAvailability } from "../model/timeline-reorder";
import {
  DEFAULT_TIMELINE_VIEW_MODE,
  readTimelineViewMode,
  writeTimelineViewMode,
} from "../model/timeline-view-mode";
import { useTimelineUrlState } from "../model/use-timeline-url-state";
import { DeleteEventDialog } from "./delete-event-dialog";
import { DeleteTimelineDialog } from "./delete-timeline-dialog";
import { EventActionsMenu } from "./event-actions-menu";
import { EventDetailDialog } from "./event-detail-dialog";
import { EventFormDialog } from "./event-form-dialog";
import { EventListView } from "./event-list-view";
import { EventStreamView } from "./event-stream-view";
import { ManageTimelinesDialog } from "./manage-timelines-dialog";
import { MoveEventDialog } from "./move-event-dialog";
import { ReadingPositionControls } from "./reading-position-controls";
import { TimelineActiveFilters } from "./timeline-active-filters";
import { TimelineEmpty } from "./timeline-empty";
import { TimelineError } from "./timeline-error";
import { TimelineFilteredEmpty } from "./timeline-filtered-empty";
import { TimelineFormDialog } from "./timeline-form-dialog";
import { TimelineLineEmpty } from "./timeline-line-empty";
import { TimelineLineSelect } from "./timeline-line-select";
import { TimelineOverviewView } from "./timeline-overview-view";
import { TimelineSkeleton } from "./timeline-skeleton";
import { TimelineToolbar } from "./timeline-toolbar";
import { TimelineViewSwitch } from "./timeline-view-switch";

type BookTimelineBlockProps = {
  book: BookView;
};

type EventDialogState =
  { event: TimelineEventView; mode: "edit" } | { mode: "closed" } | { mode: "create" };

type LineSelection =
  { kind: "all" } | { kind: "line"; timelineId: string } | { kind: "unresolved" };

type RefetchableQuery = {
  isRefetchError: boolean;
  isRefetching: boolean;
  refetch: () => Promise<unknown>;
};

type RevealSession = {
  grants: TimelineRevealGrants;
  id: number;
  scopeKey: string;
};

type TimelineManagementState =
  | { mode: "closed" }
  | { mode: "create" }
  | { mode: "delete"; timeline: TimelineView }
  | { mode: "edit"; timeline: TimelineView }
  | { mode: "manage" };

export function BookTimelineBlock({ book }: BookTimelineBlockProps) {
  const t = useTranslations("timeline");
  const tCommon = useTranslations("common");
  const { setTimelineId, setView, timelineId, view } = useTimelineUrlState();

  const readerProgress = readerProgressOf(book);
  const revealScopeKey = JSON.stringify([book.id, timelineId, readerProgress]);
  const [revealSession, setRevealSession] = useState<RevealSession>(() => ({
    grants: NO_REVEAL_GRANTS,
    id: 0,
    scopeKey: revealScopeKey,
  }));
  if (revealSession.scopeKey !== revealScopeKey) {
    setRevealSession(restartedRevealSession({ scopeKey: revealScopeKey, session: revealSession }));
  }
  const grants =
    revealSession.scopeKey === revealScopeKey ? revealSession.grants : NO_REVEAL_GRANTS;
  const projection: TimelineProjection = { bulk: grants.bulk, reader: readerProgress };

  const timelinesQuery = useBookTimelines(book.id, projection);
  const summaryQuery = useTimelineSummary(book.id);
  const bookPageShowsRefetchBanner = useBook(book.id, { enabled: false }).isRefetchError;

  const timelines = useMemo(() => timelinesQuery.data?.timelines ?? [], [timelinesQuery.data]);
  const activeTimelineId =
    timelineId !== null && timelines.some((line) => line.id === timelineId) ? timelineId : null;
  const isAllLines = activeTimelineId === null;
  const lineSelection = lineSelectionOf({ activeTimelineId, timelineId });

  const storedView = useSyncExternalStore(subscribeViewMode, readTimelineViewMode, () => null);
  const viewMode = view ?? storedView ?? DEFAULT_TIMELINE_VIEW_MODE;

  const lineLabel = useTimelineLineLabel();
  const toggledEventIdRef = useRef<Nullable<string>>(null);
  const [announcement, setAnnouncement] = useState("");

  const overviewQuery = useTimelineOverview(book.id, projection);

  const [filters, setFilters] = useState<TimelineEventsFilterState>(() =>
    createFilterState(timelineId),
  );
  const [openEventId, setOpenEventId] = useState<Nullable<string>>(null);
  const [eventDialog, setEventDialog] = useState<EventDialogState>({ mode: "closed" });
  const [moveTarget, setMoveTarget] = useState<Nullable<TimelineEventView>>(null);
  const [deleteTarget, setDeleteTarget] = useState<Nullable<TimelineEventView>>(null);
  const [management, setManagement] = useState<TimelineManagementState>({ mode: "closed" });

  useEffect(() => {
    if (timelineId === null || timelines.length === 0) return;
    if (timelines.some((line) => line.id === timelineId)) return;
    void setTimelineId(null);
  }, [setTimelineId, timelineId, timelines]);

  const eventFilters: TimelineEventsFilterState = {
    ...filters,
    sort: normalizeSortForMode(filters.sort, isAllLines),
    timelineId: activeTimelineId,
  };
  const eventsQuery = useTimelineEvents(book.id, eventFilters, {
    enabled: viewMode !== "overview",
    projection,
  });

  const readingPosition = overviewQuery.data?.readingPosition ?? null;
  const guardScope: Nullable<TimelineGuardScope> =
    readingPosition === null ? null : { bookId: book.id, grants, reader: readingPosition };
  const editorGuard: TimelineEditorGuard = {
    bookId: book.id,
    progress: readerProgress,
    reader: readingPosition,
  };

  const totalEvents = summaryQuery.data?.totalEvents;
  const selectedLineEventsCount = summaryQuery.data?.timelines.find(
    (line) => line.timelineId === activeTimelineId,
  )?.eventsCount;
  const events = eventsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const eventsState = resolveContentState({
    base: countEvidence(totalEvents),
    context: activeTimelineId === null ? undefined : countEvidence(selectedLineEventsCount),
    criteria: eventCriteriaOf(eventFilters),
    loadedCount: eventsQuery.data === undefined ? undefined : events.length,
    pageCount: eventsQuery.data?.pages.length,
    request: toContentRequest(eventsQuery),
  });
  const isUpdatingCriteria = eventsState.activity.update === "updating-criteria";
  const reorderAvailability = timelineReorderAvailability({
    filters: eventFilters,
    isCurrentList: eventsState.base.kind === "ready" && !isUpdatingCriteria,
  });

  const defaultLineId = timelines.find((line) => line.isDefault)?.id ?? timelines[0]?.id ?? null;
  const createTimelineId = activeTimelineId ?? defaultLineId;
  const eventIndexById = new Map(events.map((event, index) => [event.id, index] as const));
  const skeletonShape = viewMode === "list" ? "list" : "stream";

  function changeView(next: TimelineViewMode) {
    void setView(next);
    if (next !== "overview") writeTimelineViewMode(next);
  }

  function leaveOverview() {
    changeView(readTimelineViewMode() ?? DEFAULT_TIMELINE_VIEW_MODE);
  }

  function selectTimeline(next: Nullable<string>) {
    void setTimelineId(next);
    setFilters((prev) => ({
      ...prev,
      sort: sortForModeChange({
        nextTimelineId: next,
        previousTimelineId: activeTimelineId,
        sort: eventFilters.sort,
      }),
      timelineId: next,
    }));
  }

  function resetFilters() {
    setFilters({ ...createFilterState(activeTimelineId), sort: eventFilters.sort });
  }

  function drillDownToType(eventType: TimelineEventType) {
    void setTimelineId(null);
    setFilters({ ...createFilterState(null), eventType: [eventType], sort: "book_order" });
    changeView("stream");
  }

  function drillDownToImportance(importance: TimelineImportance) {
    void setTimelineId(null);
    setFilters({ ...createFilterState(null), importance: [importance], sort: "book_order" });
    changeView("stream");
  }

  function drillDownToLine(nextTimelineId: string) {
    void setTimelineId(nextTimelineId);
    setFilters({ ...createFilterState(nextTimelineId), sort: "timeline_order" });
    changeView("stream");
  }

  function drillDownToWithoutChapter() {
    void setTimelineId(null);
    setFilters({ ...createFilterState(null), sort: "book_order", withoutChapter: true });
    changeView("stream");
  }

  function updateGrants(update: (current: TimelineRevealGrants) => TimelineRevealGrants) {
    setRevealSession((session) =>
      session.scopeKey === revealScopeKey
        ? { ...session, grants: update(session.grants) }
        : session,
    );
  }

  function dropEventGrants(eventIds: ReadonlySet<string>) {
    updateGrants((current) => ({
      ...current,
      events: revokeEventReveals({ eventIds, grants: current.events }),
    }));
  }

  const revealHandlers: EventRevealHandlers = {
    focusToggled: (eventId, element) => {
      if (element === null || toggledEventIdRef.current !== eventId) return;
      toggledEventIdRef.current = null;
      element.focus();
    },
    hide: (eventId) => {
      toggledEventIdRef.current = eventId;
      dropEventGrants(new Set([eventId]));
      setAnnouncement(tCommon("spoiler.concealed"));
    },
    reveal: (eventId) => {
      const event = events.find((candidate) => candidate.id === eventId);
      if (event === undefined) return;
      toggledEventIdRef.current = eventId;
      updateGrants((current) => ({
        ...current,
        events: grantEventReveal({ event, grants: current.events }),
      }));
      setAnnouncement(tCommon("spoiler.revealed"));
    },
  };

  function revealAllInScope() {
    if (lineSelection.kind === "unresolved") return;
    const bulk: TimelineBulkReveal =
      lineSelection.kind === "line"
        ? { kind: "line", timelineId: lineSelection.timelineId }
        : { kind: "all" };
    updateGrants((current) => ({ ...current, bulk }));
    setAnnouncement(tCommon("spoiler.revealed"));
  }

  function restoreSpoilers() {
    setRevealSession((session) => restartedRevealSession({ scopeKey: session.scopeKey, session }));
    setAnnouncement(tCommon("spoiler.concealed"));
  }

  function bulkRevealControl(): TimelineBulkRevealControl {
    const selectedLine =
      lineSelection.kind === "line"
        ? timelines.find((line) => line.id === lineSelection.timelineId)
        : undefined;
    const scopeLabel =
      selectedLine === undefined ? t("bulkReveal.allLines") : lineLabel.ofLine(selectedLine);
    if (grants.bulk !== null) return { kind: "active", onRestore: restoreSpoilers, scopeLabel };
    if (lineSelection.kind === "unresolved") return { kind: "unavailable" };
    return { kind: "available", onConfirm: revealAllInScope, scopeLabel };
  }

  function isMaskedEvent(event: TimelineEventView): boolean {
    return guardScope === null || eventGuardReason({ event, scope: guardScope }) !== null;
  }

  function dropLineGrants(deletedTimelineId: string) {
    updateGrants((current) => ({
      bulk:
        current.bulk?.kind === "line" && current.bulk.timelineId === deletedTimelineId
          ? null
          : current.bulk,
      events: new Map(
        [...current.events].filter(([, grant]) => grant.timelineId !== deletedTimelineId),
      ),
    }));
  }

  function clearEmptyStateRestriction(kind: TimelineFilteredEmptyKind) {
    switch (kind) {
      case "filters":
        resetFilters();
        return;
      case "recap":
        setFilters((prev) => ({ ...prev, recap: false }));
        return;
      case "search":
        setFilters((prev) => ({ ...prev, search: "" }));
        return;
      case "withoutChapter":
        setFilters((prev) => ({ ...prev, withoutChapter: false }));
        return;
      default:
        assertNever(kind);
    }
  }

  function openCreateEvent() {
    setEventDialog({ mode: "create" });
  }

  function handleLineDeleted(deletedTimelineId: string) {
    dropLineGrants(deletedTimelineId);
    if (activeTimelineId === deletedTimelineId) selectTimeline(null);
    setManagement({ mode: "manage" });
  }

  function renderActions(event: TimelineEventView) {
    const index = eventIndexById.get(event.id) ?? 0;
    return (
      <EventActionsMenu
        bookId={book.id}
        canMoveToAnotherTimeline={eventMoveTargets({ event, timelines }).length > 0}
        event={event}
        firstEventId={events[0]?.id ?? null}
        hasMorePages={eventsQuery.hasNextPage}
        isFirst={index === 0}
        isLast={index === events.length - 1}
        isMasked={isMaskedEvent(event)}
        lastEventId={events[events.length - 1]?.id ?? null}
        neighborDownId={events[index + 1]?.id ?? null}
        neighborUpId={events[index - 1]?.id ?? null}
        onDelete={() => setDeleteTarget(event)}
        onEdit={() => setEventDialog({ event, mode: "edit" })}
        onMove={() => setMoveTarget(event)}
        reorderAvailability={reorderAvailability}
      />
    );
  }

  function loadMoreEvents() {
    if (eventsState.activity.canLoadMore) void eventsQuery.fetchNextPage();
  }

  function renderEmptyState(reason: EmptyReason) {
    const emptyState = resolveTimelineEmptyState({ filters: eventFilters, reason });

    if (emptyState === "book") return <TimelineEmpty onAddEvent={openCreateEvent} />;
    if (emptyState === "line") {
      return (
        <TimelineLineEmpty
          onAddEvent={openCreateEvent}
          onPickAllLines={() => void setTimelineId(null)}
        />
      );
    }
    return (
      <TimelineFilteredEmpty
        onAction={() => clearEmptyStateRestriction(emptyState)}
        state={emptyState}
      />
    );
  }

  function renderViewContent() {
    if (viewMode === "overview") {
      if (overviewQuery.data === undefined) {
        return overviewQuery.isError ? (
          <TimelineError onRetry={() => void overviewQuery.refetch()} />
        ) : (
          <TimelineSkeleton shape="stream" />
        );
      }
      return (
        <TimelineOverviewView
          onSelectImportance={drillDownToImportance}
          onSelectLine={drillDownToLine}
          onSelectType={drillDownToType}
          onSelectWithoutChapter={drillDownToWithoutChapter}
          overview={overviewQuery.data}
          timelines={timelines}
        />
      );
    }

    const { base } = eventsState;
    switch (base.kind) {
      case "empty":
        return renderEmptyState(base.reason);
      case "error":
      case "restricted":
      case "unavailable":
        return <TimelineError onRetry={() => void eventsQuery.refetch()} />;
      case "loading":
        return <TimelineSkeleton shape={skeletonShape} />;
      case "ready":
        return renderEvents();
      default:
        return assertNever(base);
    }
  }

  function renderEvents() {
    if (guardScope === null) {
      return overviewQuery.isError ? (
        <TimelineError
          message={t("readerState.error")}
          onRetry={() => void overviewQuery.refetch()}
          retryLabel={tCommon("contentState.tryAgain")}
        />
      ) : (
        <TimelineSkeleton shape={skeletonShape} />
      );
    }

    return (
      <div className="flex flex-col gap-3">
        <RefreshingRegion isRefreshing={isUpdatingCriteria}>
          {viewMode === "list" ? (
            <EventListView
              events={events}
              guard={guardScope}
              isAllLines={isAllLines}
              onOpenEvent={setOpenEventId}
              renderActions={renderActions}
              revealHandlers={revealHandlers}
            />
          ) : (
            <EventStreamView
              events={events}
              guard={guardScope}
              hasNextPage={eventsQuery.hasNextPage}
              isAllLines={isAllLines}
              onOpenEvent={setOpenEventId}
              renderActions={renderActions}
              revealHandlers={revealHandlers}
              sort={eventFilters.sort}
            />
          )}
        </RefreshingRegion>
        <InfiniteScrollFooter
          autoLoad={eventsState.activity.canLoadMore}
          errorLabel={t("states.loadMoreError")}
          onLoadMore={loadMoreEvents}
          retryLabel={t("states.retry")}
          state={eventsState.activity.pagination}
        />
      </div>
    );
  }

  function renderBody() {
    if (timelinesQuery.isLoadingError || summaryQuery.isLoadingError) {
      return <TimelineError onRetry={() => retryFailedQueries([timelinesQuery, summaryQuery])} />;
    }

    const summary = summaryQuery.data;
    if (timelinesQuery.isPending || summary === undefined) {
      return <TimelineSkeleton shape={skeletonShape} />;
    }

    const showFilterControls = viewMode !== "overview";
    const showsOverviewData = !showFilterControls || readingPosition !== null;
    const visibleQueries: readonly RefetchableQuery[] = [
      timelinesQuery,
      summaryQuery,
      ...(showFilterControls ? [eventsQuery] : []),
      ...(showsOverviewData ? [overviewQuery] : []),
    ];
    const failedRefetches = bookPageShowsRefetchBanner
      ? []
      : visibleQueries.filter((query) => query.isRefetchError);

    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3">
          {viewMode === "overview" ? (
            <div className="flex flex-col gap-2">
              <Button
                className="-ml-2.5 w-fit self-start text-muted-foreground"
                onClick={leaveOverview}
                size="sm"
                variant="ghost"
              >
                <UiIcon name="arrow-left" size={16} />
                {t("overview.back")}
              </Button>
              <div className="flex flex-col gap-0.5">
                <h3 className="font-heading text-base leading-tight font-semibold text-ink">
                  {t("overview.heading")}
                </h3>
                <p className="text-sm text-muted-foreground">{t("overview.subtitle")}</p>
              </div>
              <ReadingPositionControls bulk={bulkRevealControl()} recap={null} />
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <TimelineViewSwitch onChange={changeView} value={viewMode} />
              <div className="flex items-center gap-2">
                <Button onClick={() => changeView("overview")} size="sm" variant="secondary">
                  <UiIcon name="chart" size={16} />
                  {t("overview.action")}
                </Button>
                <Button onClick={() => setManagement({ mode: "manage" })} size="sm" variant="tonal">
                  <UiIcon name="layers" size={16} />
                  {t("manageLines")}
                </Button>
              </div>
            </div>
          )}
          {showFilterControls ? (
            <>
              <TimelineToolbar
                filters={eventFilters}
                isAllLines={isAllLines}
                linePicker={
                  <TimelineLineSelect
                    activeTimelineId={activeTimelineId}
                    onSelect={selectTimeline}
                    timelines={timelines}
                    totalEvents={summary.totalEvents}
                  />
                }
                onFiltersChange={setFilters}
              />
              <TimelineActiveFilters
                filters={eventFilters}
                onChange={setFilters}
                onClearAll={resetFilters}
              />
              <ReadingPositionControls
                bulk={bulkRevealControl()}
                recap={
                  readingPosition?.positionKnown === true
                    ? {
                        isActive: eventFilters.recap,
                        onChange: (recap) => setFilters((prev) => ({ ...prev, recap })),
                      }
                    : null
                }
              />
            </>
          ) : null}
        </div>
        <RefetchErrorBanner
          state={
            failedRefetches.length > 0
              ? {
                  isRetrying: failedRefetches.some((query) => query.isRefetching),
                  onRetry: () => {
                    for (const query of failedRefetches) void query.refetch();
                  },
                }
              : null
          }
        />
        {renderViewContent()}
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-6 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-detail-block md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground">
            <UiIcon name="calendar" size={18} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="font-heading text-base leading-tight font-semibold text-ink">
              {t("title")}
              {totalEvents !== undefined && totalEvents > 0 ? (
                <span className="font-normal text-muted-foreground tabular-nums">
                  {" · "}
                  {totalEvents}
                </span>
              ) : null}
            </h2>
            <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>
        </div>
        <Button className="hidden shrink-0 md:inline-flex" onClick={openCreateEvent} size="sm">
          <UiIcon name="plus" size={16} />
          {t("addEvent")}
        </Button>
      </header>

      {renderBody()}

      <Button
        aria-label={t("addEvent")}
        className="fixed right-5 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-full shadow-pop md:hidden"
        onClick={openCreateEvent}
      >
        <UiIcon className="size-6" name="plus" />
      </Button>

      <p className="sr-only" role="status">
        {announcement}
      </p>

      <EventDetailDialog
        eventId={openEventId}
        guard={guardScope}
        onDelete={(event) => {
          setOpenEventId(null);
          setDeleteTarget(event);
        }}
        onEdit={(event) => {
          setOpenEventId(null);
          setEventDialog({ event, mode: "edit" });
        }}
        onHide={(eventId) => dropEventGrants(new Set([eventId]))}
        onMove={setMoveTarget}
        onOpenChange={(open) => {
          if (!open) setOpenEventId(null);
        }}
        projection={projection}
        revealSession={revealSession.id}
        timelines={timelines}
      />

      <EventFormDialog
        bookId={book.id}
        createTimelineId={createTimelineId}
        editorGuard={editorGuard}
        event={eventDialog.mode === "edit" ? eventDialog.event : undefined}
        onOpenChange={(open) => {
          if (!open) setEventDialog({ mode: "closed" });
        }}
        open={eventDialog.mode !== "closed"}
        pagesCount={book.pagesCount}
        readingPosition={readingPosition}
        timelines={timelines}
      />

      <MoveEventDialog
        bookId={book.id}
        event={moveTarget}
        onOpenChange={(open) => {
          if (!open) setMoveTarget(null);
        }}
        timelines={timelines}
      />

      <DeleteEventDialog
        bookId={book.id}
        event={deleteTarget}
        isMasked={deleteTarget !== null && isMaskedEvent(deleteTarget)}
        onDeleted={(eventId) => dropEventGrants(new Set([eventId]))}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      />

      {management.mode === "manage" ? (
        <ManageTimelinesDialog
          bookId={book.id}
          onClose={() => setManagement({ mode: "closed" })}
          onCreate={() => setManagement({ mode: "create" })}
          onDelete={(timeline) => setManagement({ mode: "delete", timeline })}
          onEdit={(timeline) => {
            if (!hasHiddenLineMetadata(timeline)) setManagement({ mode: "edit", timeline });
          }}
          projection={projection}
        />
      ) : null}

      {management.mode === "create" || management.mode === "edit" ? (
        <TimelineFormDialog
          bookId={book.id}
          onClose={() => setManagement({ mode: "manage" })}
          timeline={management.mode === "edit" ? management.timeline : undefined}
          timelines={timelines}
        />
      ) : null}

      {management.mode === "delete" ? (
        <DeleteTimelineDialog
          bookId={book.id}
          onClose={() => setManagement({ mode: "manage" })}
          onDeleted={handleLineDeleted}
          timeline={management.timeline}
          timelines={timelines}
        />
      ) : null}
    </section>
  );
}

function lineSelectionOf({
  activeTimelineId,
  timelineId,
}: {
  activeTimelineId: Nullable<string>;
  timelineId: Nullable<string>;
}): LineSelection {
  if (timelineId === null) return { kind: "all" };
  if (activeTimelineId === null) return { kind: "unresolved" };
  return { kind: "line", timelineId: activeTimelineId };
}

function restartedRevealSession({
  scopeKey,
  session,
}: {
  scopeKey: string;
  session: RevealSession;
}): RevealSession {
  return { grants: NO_REVEAL_GRANTS, id: session.id + 1, scopeKey };
}

function subscribeViewMode(onChange: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
