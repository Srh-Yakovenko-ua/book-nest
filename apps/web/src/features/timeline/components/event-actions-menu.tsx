"use client";

import type { Nullable, ReorderTimelineEventInput, TimelineEventView } from "@app/shared";

import { TIMELINE_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { UiIconName } from "@/components/icons";

import { UiIcon } from "@/components/icons";
import { SpoilerEditBoundaryDialog } from "@/components/spoiler-edit-boundary-dialog";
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
  canMoveToAnotherTimeline: boolean;
  event: TimelineEventView;
  firstEventId: Nullable<string>;
  hasMorePages: boolean;
  isFirst: boolean;
  isLast: boolean;
  isMasked: boolean;
  lastEventId: Nullable<string>;
  neighborDownId: Nullable<string>;
  neighborUpId: Nullable<string>;
  onDelete: () => void;
  onEdit: () => void;
  onMove: () => void;
  reorderAvailability: TimelineReorderAvailability;
};

type ReorderBoundary = "first" | "last" | "notLoaded";

type ReorderNeighbor = Pick<ReorderTimelineEventInput, "afterEventId" | "beforeEventId">;

const BOUNDARY_LABEL_KEYS = {
  first: "firstItem",
  last: "lastItem",
  notLoaded: "loadRemaining",
} as const satisfies Record<ReorderBoundary, string>;

type ReorderItem = {
  boundary: Nullable<ReorderBoundary>;
  icon: UiIconName;
  key: "moveDown" | "moveToBottom" | "moveToTop" | "moveUp";
  neighbor: Nullable<ReorderNeighbor>;
};

export function EventActionsMenu({
  bookId,
  canMoveToAnotherTimeline,
  event,
  firstEventId,
  hasMorePages,
  isFirst,
  isLast,
  isMasked,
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
  const [isEditBoundaryOpen, setEditBoundaryOpen] = useState(false);
  const [isEditConfirmed, setEditConfirmed] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  function startEdit() {
    if (!isMasked) {
      onEdit();
      return;
    }
    setEditConfirmed(false);
    setEditBoundaryOpen(true);
  }

  function confirmMaskedEdit() {
    setEditConfirmed(true);
    setEditBoundaryOpen(false);
    onEdit();
  }

  function returnFocusAfterEditBoundary(event: Event) {
    if (isEditConfirmed) {
      event.preventDefault();
      return;
    }
    const menuTrigger = menuTriggerRef.current;
    if (!menuTrigger?.isConnected) return;
    event.preventDefault();
    menuTrigger.focus();
  }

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
  const showsReorder = !(
    reorderAvailability.kind === "blocked" && reorderAvailability.reason === "sort"
  );
  const isBlockedByFilters =
    reorderAvailability.kind === "blocked" && reorderAvailability.reason === "filters";
  const startBoundary: Nullable<ReorderBoundary> = isFirst ? "first" : null;

  const reorderItems: readonly ReorderItem[] = [
    {
      boundary: startBoundary,
      icon: "chevron-up",
      key: "moveUp",
      neighbor: neighborUpId === null ? null : { beforeEventId: neighborUpId },
    },
    {
      boundary: endBoundary({ hasMorePages, isLast }),
      icon: "chevron-down",
      key: "moveDown",
      neighbor: neighborDownId === null ? null : { afterEventId: neighborDownId },
    },
    {
      boundary: startBoundary,
      icon: "arrow-up",
      key: "moveToTop",
      neighbor: firstEventId === null ? null : { beforeEventId: firstEventId },
    },
    {
      boundary: hasMorePages ? "notLoaded" : endBoundary({ hasMorePages, isLast }),
      icon: "arrow-down",
      key: "moveToBottom",
      neighbor: lastEventId === null ? null : { afterEventId: lastEventId },
    },
  ];

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={isMasked ? t("maskedMenu") : t("menu", { title: event.title })}
            className="size-8 rounded-lg border border-border bg-card text-muted-foreground hover:border-brand hover:text-brand max-sm:touch-target"
            ref={menuTriggerRef}
            size="icon-sm"
            variant="ghost"
          >
            <UiIcon name="more" size={18} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem onSelect={startEdit}>
            <UiIcon name="edit" size={16} />
            {t("edit")}
          </DropdownMenuItem>

          {showsReorder || canMoveToAnotherTimeline ? <DropdownMenuSeparator /> : null}

          {showsReorder
            ? reorderItems.map((item) => {
                const { boundary, neighbor } = item;
                return (
                  <DropdownMenuItem
                    disabled={busy || !canReorder || boundary !== null || neighbor === null}
                    key={item.key}
                    onSelect={() => {
                      if (neighbor !== null) reorder(neighbor);
                    }}
                  >
                    <UiIcon name={item.icon} size={16} />
                    <span className="flex flex-col">
                      {t(item.key)}
                      {canReorder && boundary !== null ? (
                        <span className="text-xs text-muted-foreground">
                          {t(BOUNDARY_LABEL_KEYS[boundary])}
                        </span>
                      ) : null}
                    </span>
                  </DropdownMenuItem>
                );
              })
            : null}
          {showsReorder && isBlockedByFilters ? (
            <DropdownMenuLabel className="font-normal whitespace-normal">
              {t("reorderDisabledHint")}
            </DropdownMenuLabel>
          ) : null}
          {canMoveToAnotherTimeline ? (
            <DropdownMenuItem onSelect={onMove}>
              <UiIcon name="swap" size={16} />
              {t("moveToLine")}
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuSeparator />

          <DropdownMenuItem onSelect={onDelete} variant="destructive">
            <UiIcon name="trash" size={16} />
            {t("delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {isMasked ? (
        <SpoilerEditBoundaryDialog
          onCloseAutoFocus={returnFocusAfterEditBoundary}
          onConfirm={confirmMaskedEdit}
          onOpenChange={setEditBoundaryOpen}
          open={isEditBoundaryOpen}
        />
      ) : null}
    </>
  );
}

function endBoundary({
  hasMorePages,
  isLast,
}: {
  hasMorePages: boolean;
  isLast: boolean;
}): Nullable<ReorderBoundary> {
  if (!isLast) return null;
  return hasMorePages ? "notLoaded" : "last";
}
