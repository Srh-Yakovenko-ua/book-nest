import type { Nullable, TimelineReadingPosition } from "@app/shared";

import { resolveTimelineReadingPosition, TIMELINE_ERROR_CODES } from "@app/shared";

import type { TimelineRevealScope } from "../domain/event-visibility.js";
import type { TimelineLineProjection } from "../domain/timeline-line-projection.js";
import type { BookReadingContext } from "../infrastructure/timeline.repository.js";

import { NotFoundError } from "../../../core/exceptions/errors.js";
import { NO_REVEAL } from "../domain/event-visibility.js";
import { projectTimelineLines } from "../domain/timeline-line-projection.js";
import { TimelineRepository } from "../infrastructure/timeline.repository.js";

export async function loadLineProjection({
  bookId,
  reader,
  repository,
  reveal,
}: {
  bookId: string;
  reader: TimelineReadingPosition;
  repository: TimelineRepository;
  reveal: TimelineRevealScope;
}): Promise<TimelineLineProjection> {
  const lines = await repository.listLineStates({ bookId, reader });
  return projectTimelineLines({ lines, reveal });
}

export async function loadWriteLineProjection({
  bookId,
  repository,
  userId,
}: {
  bookId: string;
  repository: TimelineRepository;
  userId: string;
}): Promise<TimelineLineProjection> {
  const context = await requireBookContext({ bookId, repository, userId });
  return loadLineProjection({
    bookId,
    reader: resolveTimelineReadingPosition(context),
    repository,
    reveal: NO_REVEAL,
  });
}

export async function requireBookContext({
  bookId,
  repository,
  userId,
}: {
  bookId: string;
  repository: TimelineRepository;
  userId: string;
}): Promise<BookReadingContext> {
  const context = await repository.findBookContext({ bookId, userId });
  if (context === null) {
    throw new NotFoundError("Book not found", { code: TIMELINE_ERROR_CODES.bookNotFound });
  }
  return context;
}

export function requireProjectedEvent<View>(view: Nullable<View>): View {
  if (view === null) {
    throw new NotFoundError("Event not found", { code: TIMELINE_ERROR_CODES.eventNotFound });
  }
  return view;
}

export function requireProjectedTimeline<View>(view: Nullable<View>): View {
  if (view === null) {
    throw new NotFoundError("Timeline not found", { code: TIMELINE_ERROR_CODES.timelineNotFound });
  }
  return view;
}
