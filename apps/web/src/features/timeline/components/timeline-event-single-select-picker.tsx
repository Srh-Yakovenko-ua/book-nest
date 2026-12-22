"use client";

import type { Nullable, TimelineEventPreview, TimelineEventView } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { UiIcon } from "@/components/icons";
import { SingleSelectPicker } from "@/components/single-select-picker";
import { Button } from "@/components/ui/button";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { toContentRequest } from "@/lib/content-state";

import type { TimelineEditorGuard } from "../model/editor-target-guard";

import { useTimelineEvents } from "../api/use-timeline-events";
import { markerStyle } from "../model/color-key";
import { isEditorTargetShown } from "../model/editor-target-guard";
import { eventTypeMeta } from "../model/event-type-meta";
import { createFilterState } from "../model/timeline-events-query";
import { useTimelineLineLabel } from "../model/timeline-line-label";

const EVENT_PICKER = {
  searchDebounceMs: 300,
  serverSearchMinLength: 2,
} as const;

type TimelineEventSelection = {
  event: Nullable<TimelineEventPreview | TimelineEventView>;
  id: string;
};

type TimelineEventSingleSelectPickerProps = {
  bookId: string;
  disabled?: boolean;
  excludeIds: readonly string[];
  guard: TimelineEditorGuard;
  labelledBy: string;
  onClear?: () => void;
  onRevealTarget: (eventId: string) => void;
  onSelect: (event: TimelineEventView) => void;
  ref?: Ref<HTMLInputElement>;
  revealedIds: ReadonlySet<string>;
  searchLabel: string;
  value: Nullable<TimelineEventSelection>;
};

export function TimelineEventSingleSelectPicker({
  bookId,
  disabled,
  excludeIds,
  guard,
  labelledBy,
  onClear,
  onRevealTarget,
  onSelect,
  ref,
  revealedIds,
  searchLabel,
  value,
}: TimelineEventSingleSelectPickerProps) {
  const t = useTranslations("timeline");
  const id = useId();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query.trim(), EVENT_PICKER.searchDebounceMs);
  const search = debouncedQuery.length >= EVENT_PICKER.serverSearchMinLength ? debouncedQuery : "";

  const eventsQuery = useTimelineEvents(
    bookId,
    { ...createFilterState(null), search },
    { projection: { bulk: null, reader: guard.progress } },
  );

  function isShown(event: TimelineEventPreview | TimelineEventView): boolean {
    return isEditorTargetShown({ guard, revealedIds, target: event });
  }

  return (
    <SingleSelectPicker
      appliedSearch={debouncedQuery}
      disabled={disabled}
      id={id}
      labelledBy={labelledBy}
      labels={{
        change: t("picker.change"),
        clear: t("form.resolvedByClear"),
        collapse: t("picker.collapse"),
        empty: t("picker.empty"),
        loadError: t("picker.error"),
        loading: t("picker.loading"),
        loadMoreError: t("states.loadMoreError"),
        noMatch: t("states.searchEmptyText"),
        results: t("picker.results"),
        resultsCount: (count) => t("picker.resultsCount", { count }),
        retry: t("states.retry"),
        search: searchLabel,
      }}
      onChange={onSelect}
      onClear={onClear}
      onSearchChange={setQuery}
      ref={ref}
      renderOption={(event) => (isShown(event) ? <EventOption event={event} /> : <HiddenEvent />)}
      renderOptionAction={(event) =>
        isShown(event) ? null : (
          <RevealEventButton disabled={disabled} onReveal={() => onRevealTarget(event.id)} />
        )
      }
      renderValue={({ action, detailsId, value: selection }) => (
        <SelectedEvent
          action={action}
          detailsId={detailsId}
          event={selection.event}
          isShown={selection.event !== null && isShown(selection.event)}
          onReveal={() => onRevealTarget(selection.id)}
        />
      )}
      results={{
        fetchNextPage: eventsQuery.fetchNextPage,
        items: eventsQuery.data?.pages
          .flatMap((page) => page.items)
          .filter((event) => !excludeIds.includes(event.id)),
        pageCount: eventsQuery.data?.pages.length,
        refetch: eventsQuery.refetch,
        request: toContentRequest(eventsQuery),
      }}
      search={query}
      staleResultsClassName="[&_[data-slot=label]]:opacity-60"
      value={value}
    />
  );
}

function EventOption({ event }: { event: TimelineEventView }) {
  const typeMeta = eventTypeMeta(event.eventType);

  return (
    <>
      <UiIcon className="shrink-0 text-icon" name={typeMeta.icon} size={15} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium break-words text-ink">{event.title}</span>
        <EventPlace
          event={event}
          marker={
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full"
              style={markerStyle(event.timelineColorKey)}
            />
          }
        />
      </span>
    </>
  );
}

function EventPlace({
  event,
  marker,
}: {
  event: TimelineEventPreview | TimelineEventView;
  marker?: ReactNode;
}) {
  const t = useTranslations("timeline");
  const lineLabel = useTimelineLineLabel();

  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
      <span className="inline-flex min-w-0 items-center gap-1.5">
        {marker}
        <span className="min-w-0 break-words">{lineLabel.ofEvent(event)}</span>
      </span>
      {event.chapter === null ? null : <span className="min-w-0 break-words">{event.chapter}</span>}
      {event.pageNumber === null ? null : (
        <span className="tabular-nums">{t("list.page", { page: event.pageNumber })}</span>
      )}
    </span>
  );
}

function HiddenEvent() {
  const t = useTranslations("common.spoiler");

  return (
    <>
      <UiIcon className="shrink-0 text-icon" name="eye-off" size={15} />
      <span className="min-w-0 text-sm break-words text-muted-foreground">{t("hidden")}</span>
    </>
  );
}

function RevealEventButton({ disabled, onReveal }: { disabled?: boolean; onReveal: () => void }) {
  const t = useTranslations("timeline.form");

  return (
    <Button
      className="h-11 sm:h-8"
      disabled={disabled}
      onClick={onReveal}
      size="sm"
      type="button"
      variant="ghost"
    >
      <UiIcon name="eye" size={14} />
      {t("revealLinked")}
    </Button>
  );
}

function SelectedEvent({
  action,
  detailsId,
  event,
  isShown,
  onReveal,
}: {
  action: ReactNode;
  detailsId: string;
  event: Nullable<TimelineEventPreview | TimelineEventView>;
  isShown: boolean;
  onReveal: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
      <span className="flex min-w-0 flex-1 basis-40 items-center gap-2" id={detailsId}>
        <SelectedEventIdentity event={event} isShown={isShown} />
      </span>
      {event === null || isShown ? null : <RevealEventButton onReveal={onReveal} />}
      {action}
    </div>
  );
}

function SelectedEventIdentity({
  event,
  isShown,
}: {
  event: Nullable<TimelineEventPreview | TimelineEventView>;
  isShown: boolean;
}) {
  const t = useTranslations("timeline.form");

  if (event === null) {
    return <span className="text-sm text-muted-foreground">{t("resolvedByLoading")}</span>;
  }
  if (!isShown) return <HiddenEvent />;

  return (
    <>
      <UiIcon className="shrink-0 text-success" name="check-circle" size={15} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm break-words text-foreground">{event.title}</span>
        <EventPlace event={event} />
      </span>
    </>
  );
}
