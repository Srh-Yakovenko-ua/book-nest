import type { ReadingStatus } from "@app/shared";

import { UNREAD_READING_STATUSES } from "@app/shared";

const STARTABLE_FROM_QUEUE_STATUSES: ReadonlySet<ReadingStatus> = new Set(UNREAD_READING_STATUSES);

export function isStartableFromQueue(readingStatus: ReadingStatus): boolean {
  return STARTABLE_FROM_QUEUE_STATUSES.has(readingStatus);
}
