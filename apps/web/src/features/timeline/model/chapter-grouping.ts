import type { Nullable, TimelineEventView } from "@app/shared";

export type ChapterGroup = {
  chapter: Nullable<string>;
  events: TimelineEventView[];
  key: string;
};

type ChapterGroupingOptions = {
  isProtected?: (event: TimelineEventView) => boolean;
};

export function groupEventsByChapter(
  events: readonly TimelineEventView[],
  { isProtected = () => false }: ChapterGroupingOptions = {},
): ChapterGroup[] {
  const groups: ChapterGroup[] = [];
  const byKey = new Map<string, ChapterGroup>();
  const leadingProtected: TimelineEventView[] = [];
  let latestGroup: Nullable<ChapterGroup> = null;

  for (const event of events) {
    if (isProtected(event)) {
      if (latestGroup === null) leadingProtected.push(event);
      else latestGroup.events.push(event);
      continue;
    }

    const trimmed = event.chapter?.trim() ?? "";
    const chapter = trimmed.length === 0 ? null : trimmed;
    const key = chapter ?? "";
    const existing = byKey.get(key);
    if (existing === undefined) {
      const group: ChapterGroup = { chapter, events: [...leadingProtected.splice(0), event], key };
      byKey.set(key, group);
      groups.push(group);
      latestGroup = group;
    } else {
      existing.events.push(event);
      latestGroup = existing;
    }
  }

  if (leadingProtected.length > 0) {
    groups.push({ chapter: null, events: leadingProtected, key: "" });
  }

  return groups;
}
