import type { Nullable, ReadingStatus } from "@app/shared";

import { isClosedReadingStatus, isInProgressReadingStatus } from "@app/shared";

export function canBulkAddToReadingQueue({
  queuePosition,
  readingStatus,
}: {
  queuePosition: Nullable<number>;
  readingStatus: ReadingStatus;
}): boolean {
  if (queuePosition !== null) {
    return false;
  }
  return !isClosedReadingStatus(readingStatus) && !isInProgressReadingStatus(readingStatus);
}
