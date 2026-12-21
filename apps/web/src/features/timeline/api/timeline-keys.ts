import type { Nullable, TimelineListView, TimelineView } from "@app/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

import type { TimelineEventsFilterState } from "../model/timeline-events-query";
import type { TimelineProjection } from "../model/timeline-projection";

const TIMELINE_ROOT = "/api/timeline";

export const timelineKeys = {
  event: (eventId: string) => [...timelineKeys.eventDetails, eventId] as const,
  eventDetails: [TIMELINE_ROOT, "event"] as const,
  events: (bookId: string) => [TIMELINE_ROOT, "events", bookId] as const,
  eventsList: (
    bookId: string,
    filters: TimelineEventsFilterState,
    projection: TimelineProjection,
  ) => [TIMELINE_ROOT, "events", bookId, filters, projection] as const,
  eventView: (eventId: string, projection: Nullable<TimelineProjection>) =>
    [...timelineKeys.event(eventId), projection] as const,
  locations: (bookId: string) => [...timelineKeys.locationsRoot, bookId] as const,
  locationsRoot: [TIMELINE_ROOT, "locations"] as const,
  overview: (bookId: string) => [TIMELINE_ROOT, "overview", bookId] as const,
  overviewView: (bookId: string, projection: TimelineProjection) =>
    [...timelineKeys.overview(bookId), projection] as const,
  root: [TIMELINE_ROOT] as const,
  summary: (bookId: string) => [TIMELINE_ROOT, "summary", bookId] as const,
  timelines: (bookId: string) => [TIMELINE_ROOT, "lines", bookId] as const,
  timelinesView: (bookId: string, projection: TimelineProjection) =>
    [...timelineKeys.timelines(bookId), projection] as const,
};

type TimelineBookScope = {
  bookId: string;
};

export async function invalidateTimelineAggregateQueries(
  queryClient: QueryClient,
  { bookId }: TimelineBookScope,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: timelineKeys.timelines(bookId) }),
    queryClient.invalidateQueries({ queryKey: timelineKeys.summary(bookId) }),
    queryClient.invalidateQueries({ queryKey: timelineKeys.overview(bookId) }),
  ]);
}

export async function invalidateTimelineEventDetails(
  queryClient: QueryClient,
  { eventIds }: { eventIds: ReadonlyArray<Nullable<string> | undefined> },
): Promise<void> {
  const uniqueEventIds = new Set(eventIds.filter((eventId) => typeof eventId === "string"));
  await Promise.all(
    [...uniqueEventIds].map((eventId) =>
      queryClient.invalidateQueries({ queryKey: timelineKeys.event(eventId) }),
    ),
  );
}

export async function invalidateTimelineEventQueries(
  queryClient: QueryClient,
  { bookId }: TimelineBookScope,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: timelineKeys.events(bookId) }),
    queryClient.invalidateQueries({ queryKey: timelineKeys.eventDetails }),
  ]);
}

export async function invalidateTimelineLineQueries(
  queryClient: QueryClient,
  scope: TimelineBookScope,
): Promise<void> {
  await Promise.all([
    invalidateTimelineAggregateQueries(queryClient, scope),
    invalidateTimelineEventQueries(queryClient, scope),
  ]);
}

export function invalidateTimelineLocations(
  queryClient: QueryClient,
  { bookId }: TimelineBookScope,
): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: timelineKeys.locations(bookId) });
}

export function writeTimelineList(
  queryClient: QueryClient,
  { bookId, list }: TimelineBookScope & { list: TimelineListView },
): Promise<void> {
  const linesKey = timelineKeys.timelines(bookId);
  const cachedViews = queryClient.getQueriesData<TimelineListView>({ queryKey: linesKey });
  for (const [queryKey, cached] of cachedViews) {
    if (cached === undefined) continue;
    queryClient.setQueryData<TimelineListView>(
      queryKey,
      isRevealedLinesView(queryKey)
        ? { timelines: list.timelines.map((line) => withKnownMetadata({ cached, line })) }
        : list,
    );
  }
  return queryClient.invalidateQueries({
    predicate: (query) => isRevealedLinesView(query.queryKey),
    queryKey: linesKey,
  });
}

function isRevealedLinesView(queryKey: QueryKey): boolean {
  const [, , , projection] = queryKey;
  return (
    typeof projection === "object" &&
    projection !== null &&
    "bulk" in projection &&
    projection.bulk !== null
  );
}

function withKnownMetadata({
  cached,
  line,
}: {
  cached: TimelineListView;
  line: TimelineView;
}): TimelineView {
  if (line.name !== null) return line;
  const known = cached.timelines.find((candidate) => candidate.id === line.id);
  if (known === undefined) return line;
  return { ...line, colorKey: known.colorKey, description: known.description, name: known.name };
}
