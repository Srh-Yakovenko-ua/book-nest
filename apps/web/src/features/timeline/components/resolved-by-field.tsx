"use client";

import type { Nullable, TimelineEventPreview, TimelineEventView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { TimelineEditorGuard } from "../model/editor-target-guard";

import { TimelineEventSingleSelectPicker } from "./timeline-event-single-select-picker";

type ResolvedByFieldProps = {
  bookId: string;
  guard: TimelineEditorGuard;
  initialPreview: Nullable<TimelineEventPreview>;
  labelledBy: string;
  onChange: (eventId: Nullable<string>) => void;
  selfEventId: Nullable<string>;
  value: Nullable<string>;
};

export function ResolvedByField({
  bookId,
  guard,
  initialPreview,
  labelledBy,
  onChange,
  selfEventId,
  value,
}: ResolvedByFieldProps) {
  const t = useTranslations("timeline.form");
  const [picked, setPicked] = useState<Nullable<TimelineEventView>>(null);
  const [revealedIds, setRevealedIds] = useState<ReadonlySet<string>>(() => new Set());

  const selected = [picked, initialPreview].find((event) => event?.id === value) ?? null;

  return (
    <TimelineEventSingleSelectPicker
      bookId={bookId}
      excludeIds={selfEventId === null ? [] : [selfEventId]}
      guard={guard}
      labelledBy={labelledBy}
      onClear={() => onChange(null)}
      onRevealTarget={(eventId) => setRevealedIds((current) => new Set(current).add(eventId))}
      onSelect={(event) => {
        setPicked(event);
        onChange(event.id);
      }}
      revealedIds={revealedIds}
      searchLabel={t("resolvedBySearchPlaceholder")}
      value={value === null ? null : { event: selected, id: value }}
    />
  );
}
