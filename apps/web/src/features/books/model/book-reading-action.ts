import type { Nullable, ReadingStatus } from "@app/shared";

import {
  isClosedReadingStatus,
  isInProgressReadingStatus,
  UNREAD_READING_STATUSES,
} from "@app/shared";

import type { UiIconName } from "@/components/icons";

export type ReadingFormIntent = Exclude<ReadingIntent, "progress">;

export type ReadingIntent =
  "editStatus" | "finish" | "pause" | "progress" | "reread" | "resume" | "return" | "start";

type ReadingIntentPresentation = {
  icon: UiIconName;
  labelKey: ReadingIntent;
};

export const READING_INTENT_PRESENTATION = {
  editStatus: { icon: "swap", labelKey: "editStatus" },
  finish: { icon: "check-circle", labelKey: "finish" },
  pause: { icon: "clock", labelKey: "pause" },
  progress: { icon: "book", labelKey: "progress" },
  reread: { icon: "refresh", labelKey: "reread" },
  resume: { icon: "book", labelKey: "resume" },
  return: { icon: "book", labelKey: "return" },
  start: { icon: "book", labelKey: "start" },
} as const satisfies Record<ReadingIntent, ReadingIntentPresentation>;

export type QueueAddBlock = "alreadyQueued" | "closedStatus" | "readingNow";

export type QueueReadingIntent = Extract<ReadingIntent, "progress" | "resume" | "start">;

const UNREAD_STATUS_SET: ReadonlySet<ReadingStatus> = new Set(UNREAD_READING_STATUSES);

type QueueState = { queued: boolean; status: ReadingStatus };

export function canAddToQueue(state: QueueState): boolean {
  return queueAddBlock(state) === null;
}

export function canMarkFinished(status: ReadingStatus): boolean {
  return status !== "finished";
}

export function canRemoveFromQueue({ queued }: Pick<QueueState, "queued">): boolean {
  return queued;
}

export function canStartFromQueue({ queued, status }: QueueState): boolean {
  return queued && isUnreadReadingStatus(status);
}

export function isQueueRemovedOnStatus(status: ReadingStatus): boolean {
  return isClosedReadingStatus(status);
}

export function isUnreadReadingStatus(status: ReadingStatus): boolean {
  return UNREAD_STATUS_SET.has(status);
}

export function primaryReadingIntent(status: ReadingStatus): ReadingIntent {
  switch (status) {
    case "dnf":
      return "return";
    case "finished":
      return "reread";
    case "not_started":
    case "want_to_read":
      return "start";
    case "paused":
      return "resume";
    case "reading":
    case "rereading":
      return "progress";
  }
}

export function queueAddBlock({ queued, status }: QueueState): Nullable<QueueAddBlock> {
  if (queued) return "alreadyQueued";
  if (isInProgressReadingStatus(status)) return "readingNow";
  if (isClosedReadingStatus(status)) return "closedStatus";
  return null;
}

export function queueReadingIntent(status: ReadingStatus): Nullable<QueueReadingIntent> {
  if (canStartFromQueue({ queued: true, status })) return "start";
  if (status === "paused") return "resume";
  if (isInProgressReadingStatus(status)) return "progress";
  return null;
}
