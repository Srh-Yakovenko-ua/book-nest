import type { TimelineEventView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import type { TimelineGuardScope } from "../model/event-guard";
import type { EventRevealHandlers } from "./event-reveal-controls";

import { eventVisibility, visibleThreadStatus } from "../model/event-guard";
import { EventListRow } from "./event-list-row";

type EventListViewProps = {
  events: TimelineEventView[];
  guard: TimelineGuardScope;
  isAllLines: boolean;
  onOpenEvent: (eventId: string) => void;
  renderActions?: (event: TimelineEventView) => ReactNode;
  revealHandlers: EventRevealHandlers;
};

const LIST_GRID = {
  allLines: "md:grid-cols-[1rem_minmax(0,1fr)_8rem_6.5rem_2.75rem]",
  base: "gap-3 px-3 md:grid md:items-start",
  singleLine: "md:grid-cols-[minmax(0,1fr)_8rem_6.5rem_2.75rem]",
} as const;

export function EventListView({
  events,
  guard,
  isAllLines,
  onOpenEvent,
  renderActions,
  revealHandlers,
}: EventListViewProps) {
  const t = useTranslations("timeline.list");
  const gridTemplate = cn(LIST_GRID.base, isAllLines ? LIST_GRID.allLines : LIST_GRID.singleLine);

  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div
        className={cn(
          "hidden border-b border-border bg-secondary/50 py-2 text-xs font-semibold text-muted-foreground",
          gridTemplate,
        )}
      >
        {isAllLines ? <span aria-hidden /> : null}
        <span>{t("event")}</span>
        <span>{t("type")}</span>
        <span>{t("importance")}</span>
        <span>
          <span className="sr-only">{t("actions")}</span>
        </span>
      </div>

      <div className="divide-y divide-border">
        {events.map((event) => (
          <EventListRow
            actions={renderActions?.(event)}
            event={event}
            gridTemplate={gridTemplate}
            isAllLines={isAllLines}
            key={event.id}
            onOpen={onOpenEvent}
            revealHandlers={revealHandlers}
            threadStatus={visibleThreadStatus({ event, scope: guard })}
            visibility={eventVisibility({ event, scope: guard })}
          />
        ))}
      </div>
    </div>
  );
}
