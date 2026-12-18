import type { Nullable, ReadingStatus } from "@app/shared";

import { isEqual } from "date-fns";

import type {
  CreateReadingProgressData,
  ReadingChangePatch,
} from "../infrastructure/books.repository.js";

type ReadingProgressField = keyof CreateReadingProgressData;

type ReadingProgressValue = CreateReadingProgressData[ReadingProgressField];

const READING_PROGRESS_FIELDS: readonly ReadingProgressField[] = [
  "abandonedAt",
  "currentPage",
  "finishedAt",
  "impression",
  "lastProgressUpdateAt",
  "note",
  "pausedAt",
  "rating",
  "startedAt",
];

export function isReadingChangeNoop({
  currentStatus,
  patch,
  progress,
}: {
  currentStatus: ReadingStatus;
  patch: ReadingChangePatch;
  progress: Nullable<CreateReadingProgressData>;
}): boolean {
  const targetStatus = patch.book?.readingStatus ?? currentStatus;
  if (targetStatus !== currentStatus) {
    return false;
  }

  return READING_PROGRESS_FIELDS.every((field) => {
    const nextValue = patch.progress[field];
    return (
      nextValue === undefined ||
      isSameProgressValue({ current: progress?.[field] ?? null, next: nextValue })
    );
  });
}

function isSameProgressValue({
  current,
  next,
}: {
  current: ReadingProgressValue;
  next: ReadingProgressValue;
}): boolean {
  if (current instanceof Date && next instanceof Date) {
    return isEqual(current, next);
  }
  return current === next;
}
