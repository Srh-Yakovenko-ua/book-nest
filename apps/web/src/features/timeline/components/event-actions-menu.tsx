"use client";

import type { Nullable, ReorderTimelineEventInput, TimelineEventView } from "@app/shared";

import { TIMELINE_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isApiErrorCode } from "@/lib/api-errors";

import type { TimelineReorderAvailability } from "../model/timeline-reorder";

import { useReorderTimelineEvent } from "../api/use-reorder-timeline-event";

type EventActionsMenuProps = {
  bookId: string;
  event: TimelineEventView;
  firstEventId: Nullable<string>;
  hasMorePages: boolean;
  isFirst: boolean;
  isLast: boolean;
  lastEventId: Nullable<string>;
  neighborDownId: Nullable<string>;
  neighborUpId: Nullable<string>;
  onDelete: () => void;
  onEdit: () => void;
  onMove: () => void;
  reorderAvailability: TimelineReorderAvailability;
};

type ReorderNeighbor = Pick<ReorderTimelineEventInput, "afterEventId" | "beforeEventId">;

export function EventActionsMenu({
  bookId,
  event,
  firstEventId,
  hasMorePages,
  isFirst,
  isLast,
  lastEventId,
  neighborDownId,
  neighborUpId,
  onDelete,
  onEdit,
  onMove,
  reorderAvailability,
}: EventActionsMenuProps) {
  const t = useTranslations("timeline.actions");
  const tToast = useTranslations("timeline.toast");
  const reorderEvent = useReorderTimelineEvent();

  function reorder(neighbor: ReorderNeighbor) {
    if (reorderAvailability.kind !== "allowed") return;

    reorderEvent.mutate(
      {
        bookId,
        eventId: event.id,
        input: {
          ...neighbor,
          expectedUpdatedAt: event.updatedAt,
          scope: reorderAvailability.scope,
        },
      },
      {
        onError: (error) => {
          if (isApiErrorCode(error, TIMELINE_ERROR_CODES.reorderConflict)) {
            toast.error(tToast("reorderConflict"));
            return;
          }
          toast.error(tToast("reorderError"));
        },
        onSuccess: () => toast.success(tToast("reordered")),
      },
    );
  }

  const busy = reorderEvent.isPending;
  const canReorder = reorderAvailability.kind === "allowed";
  const isBlockedByCriteria =
    reorderAvailability.kind === "blocked" && reorderAvailability.reason === "criteria";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("menu", { title: event.title })}
          className="size-8 rounded-lg border border-border bg-card text-muted-foreground hover:border-brand hover:text-brand"
          size="icon-sm"
          variant="ghost"
        >
          <UiIcon name="more" size={18} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onSelect={onEdit}>
          <UiIcon name="edit" size={16} />
          {t("edit")}
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          disabled={busy || !canReorder || isFirst || neighborUpId === null}
          onSelect={() => {
            if (neighborUpId !== null) reorder({ beforeEventId: neighborUpId });
          }}
        >
          <UiIcon name="chevron-up" size={16} />
          {t("moveUp")}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={busy || !canReorder || isLast || neighborDownId === null}
          onSelect={() => {
            if (neighborDownId !== null) reorder({ afterEventId: neighborDownId });
          }}
        >
          <UiIcon name="chevron-down" size={16} />
          {t("moveDown")}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={busy || !canReorder || isFirst || firstEventId === null}
          onSelect={() => {
            if (firstEventId !== null) reorder({ beforeEventId: firstEventId });
          }}
        >
          <UiIcon name="arrow-up" size={16} />
          {t("moveToTop")}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={busy || !canReorder || isLast || hasMorePages || lastEventId === null}
          onSelect={() => {
            if (lastEventId !== null) reorder({ afterEventId: lastEventId });
          }}
        >
          <UiIcon name="arrow-down" size={16} />
          {t("moveToBottom")}
        </DropdownMenuItem>
        {isBlockedByCriteria ? (
          <DropdownMenuLabel className="font-normal whitespace-normal">
            {t("reorderDisabledHint")}
          </DropdownMenuLabel>
        ) : null}

        <DropdownMenuSeparator />

        <DropdownMenuItem onSelect={onMove}>
          <UiIcon name="swap" size={16} />
          {t("moveToLine")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onDelete} variant="destructive">
          <UiIcon name="trash" size={16} />
          {t("delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
