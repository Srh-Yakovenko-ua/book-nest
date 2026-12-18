import type { Nullable, ReadingStatus } from "@app/shared";

import { ReadingStatusSchema } from "@app/shared";
import { describe, expect, it } from "vitest";

import enMessages from "@/messages/en.json";
import ukMessages from "@/messages/uk.json";

import type { QueueAddBlock, ReadingIntent } from "./book-reading-action";

import {
  canAddToQueue,
  canMarkFinished,
  canRemoveFromQueue,
  canStartFromQueue,
  primaryReadingIntent,
  queueAddBlock,
  queueReadingIntent,
  READING_INTENT_PRESENTATION,
} from "./book-reading-action";

const EVERY_READING_INTENT: readonly ReadingIntent[] = [
  "editStatus",
  "finish",
  "pause",
  "progress",
  "reread",
  "resume",
  "return",
  "start",
];

describe("primaryReadingIntent", () => {
  it.each<{ intent: ReadingIntent; status: ReadingStatus }>([
    { intent: "start", status: "not_started" },
    { intent: "start", status: "want_to_read" },
    { intent: "progress", status: "reading" },
    { intent: "progress", status: "rereading" },
    { intent: "resume", status: "paused" },
    { intent: "reread", status: "finished" },
    { intent: "return", status: "dnf" },
  ])("offers $intent as the main action for a $status book", ({ intent, status }) => {
    expect(primaryReadingIntent(status)).toBe(intent);
  });
});

describe("canMarkFinished", () => {
  it.each<{ allowed: boolean; status: ReadingStatus }>([
    { allowed: true, status: "not_started" },
    { allowed: true, status: "want_to_read" },
    { allowed: true, status: "reading" },
    { allowed: true, status: "rereading" },
    { allowed: true, status: "paused" },
    { allowed: true, status: "dnf" },
    { allowed: false, status: "finished" },
  ])("answers $allowed for marking a $status book finished", ({ allowed, status }) => {
    expect(canMarkFinished(status)).toBe(allowed);
  });
});

describe("queue availability", () => {
  it.each<{ allowed: boolean; status: ReadingStatus }>([
    { allowed: true, status: "not_started" },
    { allowed: true, status: "want_to_read" },
    { allowed: true, status: "paused" },
    { allowed: false, status: "reading" },
    { allowed: false, status: "rereading" },
    { allowed: false, status: "finished" },
    { allowed: false, status: "dnf" },
  ])("answers $allowed for queueing a $status book outside the queue", ({ allowed, status }) => {
    expect(canAddToQueue({ queued: false, status })).toBe(allowed);
  });

  it.each(ReadingStatusSchema.options)("never queues a %s book a second time", (status) => {
    expect(canAddToQueue({ queued: true, status })).toBe(false);
  });

  it.each([
    { allowed: true, queued: true },
    { allowed: false, queued: false },
  ])("answers $allowed for removing a book when queued is $queued", ({ allowed, queued }) => {
    expect(canRemoveFromQueue({ queued })).toBe(allowed);
  });

  it.each<{ allowed: boolean; queued: boolean; status: ReadingStatus }>([
    { allowed: true, queued: true, status: "not_started" },
    { allowed: true, queued: true, status: "want_to_read" },
    { allowed: false, queued: true, status: "paused" },
    { allowed: false, queued: true, status: "reading" },
    { allowed: false, queued: true, status: "rereading" },
    { allowed: false, queued: true, status: "finished" },
    { allowed: false, queued: true, status: "dnf" },
    { allowed: false, queued: false, status: "not_started" },
    { allowed: false, queued: false, status: "want_to_read" },
  ])(
    "answers $allowed for starting a $status book from the queue when queued is $queued",
    ({ allowed, queued, status }) => {
      expect(canStartFromQueue({ queued, status })).toBe(allowed);
    },
  );
});

describe("queueAddBlock", () => {
  it.each<{ block: Nullable<QueueAddBlock>; queued: boolean; status: ReadingStatus }>([
    { block: "alreadyQueued", queued: true, status: "want_to_read" },
    { block: "alreadyQueued", queued: true, status: "paused" },
    { block: "readingNow", queued: false, status: "reading" },
    { block: "readingNow", queued: false, status: "rereading" },
    { block: "closedStatus", queued: false, status: "finished" },
    { block: "closedStatus", queued: false, status: "dnf" },
    { block: null, queued: false, status: "not_started" },
    { block: null, queued: false, status: "want_to_read" },
    { block: null, queued: false, status: "paused" },
  ])("explains $block for a $status book when queued is $queued", ({ block, queued, status }) => {
    expect(queueAddBlock({ queued, status })).toBe(block);
  });
});

describe("queueReadingIntent", () => {
  it.each<{ intent: Nullable<ReadingIntent>; status: ReadingStatus }>([
    { intent: "start", status: "not_started" },
    { intent: "start", status: "want_to_read" },
    { intent: "resume", status: "paused" },
    { intent: "progress", status: "reading" },
    { intent: "progress", status: "rereading" },
    { intent: null, status: "finished" },
    { intent: null, status: "dnf" },
  ])("offers $intent for a queued $status book", ({ intent, status }) => {
    expect(queueReadingIntent(status)).toBe(intent);
  });
});

describe("READING_INTENT_PRESENTATION", () => {
  it("describes every reading intent exactly once", () => {
    const described = Object.keys(READING_INTENT_PRESENTATION).sort();

    expect(described).toEqual([...EVERY_READING_INTENT].sort());
  });

  it.each(EVERY_READING_INTENT)("labels the %s intent in both locales", (intent) => {
    const { labelKey } = READING_INTENT_PRESENTATION[intent];

    expect(ukMessages.books.details.reading.intents[labelKey]).toMatch(/\S/);
    expect(enMessages.books.details.reading.intents[labelKey]).toMatch(/\S/);
  });
});
