import type { Nullable, TimelineEventPreview, TimelineView } from "@app/shared";

import { useTranslations } from "next-intl";

type LabelledEvent = Pick<TimelineEventPreview, "timelineName" | "timelineSlot">;

type LabelledLine = Pick<TimelineView, "name" | "slot">;

export function hasHiddenLineMetadata(line: Pick<TimelineView, "colorKey" | "name">): boolean {
  return line.name === null || line.colorKey === null;
}

export function useTimelineLineLabel() {
  const t = useTranslations("timeline");

  function label({ name, slot }: { name: Nullable<string>; slot: number }): string {
    return name ?? t("neutralLine", { slot });
  }

  return {
    ofEvent: ({ timelineName, timelineSlot }: LabelledEvent) =>
      label({ name: timelineName, slot: timelineSlot }),
    ofLine: (line: LabelledLine) => label(line),
  };
}
