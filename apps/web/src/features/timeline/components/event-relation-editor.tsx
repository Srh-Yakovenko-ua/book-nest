"use client";

import type {
  Nullable,
  TimelineEventRelationEntry,
  TimelineEventView,
  TimelineRelationType,
} from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { FieldError } from "@/components/ui/field-error";

import type { useCreateEventRelation } from "../api/use-create-event-relation";
import type { TimelineEditorGuard } from "../model/editor-target-guard";

import { useDeleteEventRelation } from "../api/use-delete-event-relation";
import { useTimelineEvent } from "../api/use-timeline-event";
import { isEditorTargetShown } from "../model/editor-target-guard";
import { useTimelineLineLabel } from "../model/timeline-line-label";
import { TimelineEventSingleSelectPicker } from "./timeline-event-single-select-picker";

const RELATION_CHIP_ORDER = [
  "related",
  "follows_from",
  "foreshadows",
] as const satisfies readonly TimelineRelationType[];

export const DEFAULT_RELATION_TYPE = "related" satisfies TimelineRelationType;

const RELATION_DRAFT_ERROR_ID = "event-relation-draft-error";

type EventRelationEditorProps = {
  addButtonRef: Ref<HTMLButtonElement>;
  bookId: string;
  createRelation: ReturnType<typeof useCreateEventRelation>;
  eventId: string;
  guard: TimelineEditorGuard;
  isDraftRejected: boolean;
  onRelationTypeChange: (relationType: TimelineRelationType) => void;
  onTargetChange: (target: Nullable<TimelineEventView>) => void;
  relationType: TimelineRelationType;
  target: Nullable<TimelineEventView>;
};

export function EventRelationEditor({
  addButtonRef,
  bookId,
  createRelation,
  eventId,
  guard,
  isDraftRejected,
  onRelationTypeChange,
  onTargetChange,
  relationType,
  target,
}: EventRelationEditorProps) {
  const t = useTranslations("timeline.form");
  const tRelation = useTranslations("timeline.relationType");
  const tInverse = useTranslations("timeline.relationTypeInverse");
  const tToast = useTranslations("timeline.toast");

  const detailQuery = useTimelineEvent(eventId, null);
  const deleteRelation = useDeleteEventRelation();

  const targetLabelId = useId();
  const targetSearchRef = useRef<HTMLInputElement>(null);
  const isAddInFlightRef = useRef(false);
  const shouldReturnFocusRef = useRef(false);

  const [revealedIds, setRevealedIds] = useState<ReadonlySet<string>>(() => new Set());

  function revealTarget(targetEventId: string) {
    setRevealedIds((current) => new Set(current).add(targetEventId));
  }

  function isTargetShown(entry: TimelineEventRelationEntry): boolean {
    return isEditorTargetShown({ guard, revealedIds, target: entry.event });
  }

  const outgoing = detailQuery.data?.relations.outgoing ?? [];
  const incoming = detailQuery.data?.relations.incoming ?? [];
  const excludeIds = [eventId, ...outgoing.map((entry) => entry.event.id)];
  const canAdd = target !== null && !createRelation.isPending;

  useEffect(() => {
    if (!shouldReturnFocusRef.current || createRelation.isPending) return;
    shouldReturnFocusRef.current = false;
    const active = document.activeElement;
    const isFocusElsewhere =
      active !== null && active !== document.body && !active.matches("[role=dialog], :disabled");
    if (!isFocusElsewhere) targetSearchRef.current?.focus();
  });

  function explainFailure() {
    toast.error(tToast("relationError"));
    void detailQuery.refetch();
  }

  function addRelation() {
    if (target === null || !canAdd || isAddInFlightRef.current) return;
    isAddInFlightRef.current = true;
    createRelation.mutate(
      { bookId, eventId, input: { relationType, targetEventId: target.id } },
      {
        onError: explainFailure,
        onSettled: () => {
          isAddInFlightRef.current = false;
        },
        onSuccess: () => {
          shouldReturnFocusRef.current = true;
          onTargetChange(null);
          onRelationTypeChange(DEFAULT_RELATION_TYPE);
          toast.success(tToast("relationAdded"));
        },
      },
    );
  }

  function removeRelation(entry: TimelineEventRelationEntry) {
    deleteRelation.mutate(
      { bookId, eventId, relationId: entry.id, targetEventId: entry.event.id },
      {
        onError: explainFailure,
        onSuccess: () => toast.success(tToast("relationRemoved")),
      },
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">{t("relationsInstantSaveHint")}</p>

      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-muted-foreground">{t("relationTypeLabel")}</span>
        <ChipGroup
          className="gap-2"
          label={t("relationTypeLabel")}
          mode="single"
          onValueChange={(value) => {
            const next = RELATION_CHIP_ORDER.find((option) => option === value);
            if (next === undefined) return;
            onRelationTypeChange(next);
          }}
          options={RELATION_CHIP_ORDER.map((option) => ({
            disabled: createRelation.isPending,
            label: tRelation(option),
            value: option,
          }))}
          size="sm"
          value={relationType}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-muted-foreground" id={targetLabelId}>
          {t("relationTargetLabel")}
        </span>
        <TimelineEventSingleSelectPicker
          bookId={bookId}
          disabled={createRelation.isPending}
          excludeIds={excludeIds}
          guard={guard}
          key={`${bookId}:${eventId}`}
          labelledBy={targetLabelId}
          onClear={() => onTargetChange(null)}
          onRevealTarget={revealTarget}
          onSelect={onTargetChange}
          ref={targetSearchRef}
          revealedIds={revealedIds}
          searchLabel={t("relationTargetPlaceholder")}
          value={target === null ? null : { event: target, id: target.id }}
        />
        <FieldError
          error={isDraftRejected ? { message: t("relationDraftPending") } : undefined}
          id={RELATION_DRAFT_ERROR_ID}
        />
        <Button
          aria-describedby={isDraftRejected ? RELATION_DRAFT_ERROR_ID : undefined}
          className="min-h-11 self-start sm:min-h-0"
          disabled={!canAdd}
          loading={createRelation.isPending}
          onClick={addRelation}
          ref={addButtonRef}
          size="sm"
          type="button"
          variant="secondary"
        >
          {t("relationAdd")}
        </Button>
      </div>

      {outgoing.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("relationsEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {outgoing.map((entry) => (
            <li
              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
              key={entry.id}
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-xs text-muted-foreground">
                  {tRelation(entry.relationType)}
                </span>
                <RelationTarget
                  entry={entry}
                  isShown={isTargetShown(entry)}
                  onReveal={() => revealTarget(entry.event.id)}
                />
              </span>
              <Button
                aria-label={t("relationRemove")}
                disabled={deleteRelation.isPending}
                onClick={() => removeRelation(entry)}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <UiIcon name="x" size={16} />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {incoming.length === 0 ? null : (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t("relationsIncoming")}
          </span>
          <ul className="flex flex-col gap-1.5">
            {incoming.map((entry) => (
              <li
                className="flex flex-col rounded-lg border border-dashed border-border px-3 py-2"
                key={entry.id}
              >
                <span className="text-xs text-muted-foreground">
                  {tInverse(entry.relationType)}
                </span>
                <RelationTarget
                  entry={entry}
                  isShown={isTargetShown(entry)}
                  onReveal={() => revealTarget(entry.event.id)}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function RelationRowMeta({ entry }: { entry: TimelineEventRelationEntry }) {
  const t = useTranslations("timeline");
  const lineLabel = useTimelineLineLabel();
  const { chapter, pageNumber } = entry.event;

  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
      <span className="truncate">{lineLabel.ofEvent(entry.event)}</span>
      {chapter === null ? null : <span className="truncate">{chapter}</span>}
      {pageNumber === null ? null : (
        <span className="tabular-nums">{t("list.page", { page: pageNumber })}</span>
      )}
    </span>
  );
}

function RelationTarget({
  entry,
  isShown,
  onReveal,
}: {
  entry: TimelineEventRelationEntry;
  isShown: boolean;
  onReveal: () => void;
}) {
  const t = useTranslations();

  if (!isShown) {
    return (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <UiIcon className="shrink-0 text-icon" name="eye-off" size={14} />
          {t("common.spoiler.hidden")}
        </span>
        <Button className="h-11 sm:h-8" onClick={onReveal} size="sm" type="button" variant="ghost">
          <UiIcon name="eye" size={14} />
          {t("timeline.form.revealLinked")}
        </Button>
      </span>
    );
  }

  return (
    <>
      <span className="truncate text-sm text-foreground">{entry.event.title}</span>
      <RelationRowMeta entry={entry} />
    </>
  );
}
