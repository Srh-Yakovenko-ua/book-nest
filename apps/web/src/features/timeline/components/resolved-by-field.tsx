"use client";

import type { Nullable, TimelineEventPreview } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { TimelineEditorGuard } from "../model/editor-target-guard";
import type { GuardableEvent } from "../model/event-guard";

import { isEditorTargetShown } from "../model/editor-target-guard";
import { TimelineEventSingleSelectPicker } from "./timeline-event-single-select-picker";

type ResolvedByFieldProps = {
  bookId: string;
  guard: TimelineEditorGuard;
  initialPreview: Nullable<TimelineEventPreview>;
  onChange: (eventId: Nullable<string>) => void;
  selfEventId: Nullable<string>;
  value: Nullable<string>;
};

type ResolvedBySelection = GuardableEvent & {
  title: string;
};

export function ResolvedByField({
  bookId,
  guard,
  initialPreview,
  onChange,
  selfEventId,
  value,
}: ResolvedByFieldProps) {
  const t = useTranslations("timeline.form");
  const tCommon = useTranslations("common");
  const [selection, setSelection] = useState<Nullable<ResolvedBySelection>>(null);
  const [revealedIds, setRevealedIds] = useState<ReadonlySet<string>>(() => new Set());

  const excludeIds = selfEventId === null ? [] : [selfEventId];
  const selected = selection ?? (initialPreview?.id === value ? initialPreview : null);

  function revealTarget(eventId: string) {
    setRevealedIds((current) => new Set(current).add(eventId));
  }

  if (value !== null) {
    const isSelectedShown =
      selected !== null && isEditorTargetShown({ guard, revealedIds, target: selected });
    const label = selectionLabel({
      hiddenLabel: tCommon("spoiler.hidden"),
      isShown: isSelectedShown,
      loadingLabel: t("resolvedByLoading"),
      selected,
    });

    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <span className="inline-flex min-w-0 items-center gap-2 text-sm text-foreground">
          <UiIcon className="shrink-0 text-success" name="check-circle" size={15} />
          <span className={cn("truncate", !isSelectedShown && "text-muted-foreground")}>
            {label}
          </span>
        </span>
        <span className="flex items-center gap-1">
          {selected !== null && !isSelectedShown ? (
            <Button
              onClick={() => revealTarget(selected.id)}
              size="sm"
              type="button"
              variant="ghost"
            >
              <UiIcon name="eye" size={14} />
              {t("revealLinked")}
            </Button>
          ) : null}
          <Button
            onClick={() => {
              setSelection(null);
              onChange(null);
            }}
            size="sm"
            type="button"
            variant="ghost"
          >
            {t("resolvedByClear")}
          </Button>
        </span>
      </div>
    );
  }

  return (
    <TimelineEventSingleSelectPicker
      bookId={bookId}
      excludeIds={excludeIds}
      guard={guard}
      onRevealTarget={revealTarget}
      onSelect={(event) => {
        setSelection(event);
        onChange(event.id);
      }}
      revealedIds={revealedIds}
      searchLabel={t("resolvedBySearchPlaceholder")}
      selectedId={value}
    />
  );
}

function selectionLabel({
  hiddenLabel,
  isShown,
  loadingLabel,
  selected,
}: {
  hiddenLabel: string;
  isShown: boolean;
  loadingLabel: string;
  selected: Nullable<ResolvedBySelection>;
}): string {
  if (selected === null) return loadingLabel;
  return isShown ? selected.title : hiddenLabel;
}
