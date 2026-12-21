"use client";

import type { Nullable, TimelineColorKey, TimelineEventSort, TimelineEventView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useLayoutEffect, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import type { TimelineGuardScope } from "../model/event-guard";
import type { EventCardContextMode } from "./event-card";
import type { EventRevealHandlers } from "./event-reveal-controls";

import { groupEventsByChapter } from "../model/chapter-grouping";
import { markerStyle } from "../model/color-key";
import { eventVisibility, visibleThreadStatus } from "../model/event-guard";
import { readingMarkerIndex } from "../model/reading-position";
import { EventCard } from "./event-card";
import { EventHideButton, GuardedEventGate } from "./event-reveal-controls";
import { PositionMarker } from "./position-marker";

type EventStreamViewProps = {
  events: TimelineEventView[];
  guard: TimelineGuardScope;
  hasNextPage: boolean;
  isAllLines: boolean;
  onOpenEvent: (eventId: string) => void;
  renderActions?: (event: TimelineEventView) => ReactNode;
  revealHandlers: EventRevealHandlers;
  sort: TimelineEventSort;
};

export function EventStreamView({
  events,
  guard,
  hasNextPage,
  isAllLines,
  onOpenEvent,
  renderActions,
  revealHandlers,
  sort,
}: EventStreamViewProps) {
  const t = useTranslations("timeline");
  const currentPage = guard.reader.currentPage;

  const visibilityOf = (event: TimelineEventView) => eventVisibility({ event, scope: guard });
  const isProtected = (event: TimelineEventView) => visibilityOf(event).kind === "masked";

  const isChapterGrouped = sort === "book_order";
  const showsStoryTimeDividers = !isAllLines && sort === "timeline_order";
  const contextMode = resolveContextMode({ isAllLines, sort });
  const groups = isChapterGrouped ? groupEventsByChapter(events, { isProtected }) : null;
  const sequence = groups === null ? events : groups.flatMap((group) => group.events);
  const markerIndex = isChapterGrouped
    ? readingMarkerIndex({
        currentPage,
        events: sequence.map((event) => ({ pageNumber: markerPageOf(event) })),
        hasNextPage,
      })
    : null;

  function markerPageOf(event: TimelineEventView): Nullable<number> {
    const visibility = visibilityOf(event);
    if (visibility.kind === "masked" && visibility.reason !== "future") return null;
    return event.pageNumber;
  }

  function renderEvent(event: TimelineEventView, hasConnector: boolean): ReactNode {
    const visibility = visibilityOf(event);
    const toggleRef = (element: Nullable<HTMLButtonElement>) =>
      revealHandlers.focusToggled(event.id, element);

    if (visibility.kind === "masked") {
      return (
        <StreamRow colorKey={null} hasConnector={hasConnector} key={event.id}>
          <GuardedEventGate
            actions={renderActions?.(event)}
            onReveal={() => revealHandlers.reveal(event.id)}
            reason={visibility.reason}
            revealRef={toggleRef}
          />
        </StreamRow>
      );
    }

    return (
      <StreamRow colorKey={event.timelineColorKey} hasConnector={hasConnector} key={event.id}>
        <div className="flex flex-col gap-1">
          <EventCard
            actions={renderActions?.(event)}
            contextMode={contextMode}
            event={event}
            onOpen={onOpenEvent}
            showTimelineName={isAllLines}
            threadStatus={visibleThreadStatus({ event, scope: guard })}
          />
          {visibility.kind === "revealed" && visibility.grant === "event" ? (
            <EventHideButton
              buttonRef={toggleRef}
              className="self-start"
              onHide={() => revealHandlers.hide(event.id)}
            />
          ) : null}
        </div>
      </StreamRow>
    );
  }

  const nodes: ReactNode[] = [];
  let index = 0;

  function pushMarker() {
    if (markerIndex === null || index !== markerIndex || currentPage === null) return;
    nodes.push(<PositionMarker key={`marker-${index}`} page={currentPage} />);
  }

  if (groups === null) {
    let previousStoryTime: Nullable<string> = null;
    for (const event of events) {
      pushMarker();
      const storyTime = isProtected(event) ? null : event.storyTime;
      if (showsStoryTimeDividers && storyTime !== null && storyTime !== previousStoryTime) {
        nodes.push(<StoryTimeDivider key={`story-${event.id}`} label={storyTime} />);
      }
      if (storyTime !== null) previousStoryTime = storyTime;
      nodes.push(renderEvent(event, index < events.length - 1));
      index += 1;
    }
  } else {
    for (const group of groups) {
      if (group.events.some((event) => !isProtected(event))) {
        nodes.push(
          <ChapterHeader
            chapter={group.chapter}
            key={`chapter-${group.key}`}
            noChapterLabel={t("noChapter")}
          />,
        );
      }
      group.events.forEach((event, positionInGroup) => {
        pushMarker();
        nodes.push(renderEvent(event, positionInGroup < group.events.length - 1));
        index += 1;
      });
    }
  }

  pushMarker();

  return <div className="flex flex-col">{nodes}</div>;
}

function ChapterHeader({
  chapter,
  noChapterLabel,
}: {
  chapter: Nullable<string>;
  noChapterLabel: string;
}) {
  const [labelNode, setLabelNode] = useState<Nullable<HTMLSpanElement>>(null);
  const [isTruncated, setIsTruncated] = useState(false);
  const text = chapter ?? noChapterLabel;

  useLayoutEffect(() => {
    if (labelNode === null) return;

    const measure = () => setIsTruncated(labelNode.scrollWidth > labelNode.clientWidth);

    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(labelNode);

    return () => observer.disconnect();
  }, [labelNode, text]);

  const label = (
    <span
      className={cn(
        "min-w-0 truncate font-heading text-[15px] leading-snug font-semibold",
        chapter === null ? "text-muted-foreground" : "text-ink",
      )}
      ref={setLabelNode}
    >
      {text}
    </span>
  );

  return (
    <div className="flex items-center gap-3 pt-8 pb-3 first:pt-0">
      {isTruncated ? (
        <Tooltip>
          <TooltipTrigger asChild>{label}</TooltipTrigger>
          <TooltipContent>{text}</TooltipContent>
        </Tooltip>
      ) : (
        label
      )}
      <span aria-hidden className="h-px flex-1 bg-border" />
    </div>
  );
}

function resolveContextMode({
  isAllLines,
  sort,
}: {
  isAllLines: boolean;
  sort: TimelineEventSort;
}): EventCardContextMode {
  if (sort === "book_order") return "withoutChapter";
  if (!isAllLines && sort === "timeline_order") return "withoutStoryTime";
  return "full";
}

function StoryTimeDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 py-1 pl-6 text-xs text-muted-foreground">
      <UiIcon name="clock" size={12} />
      <span>{label}</span>
    </div>
  );
}

function StreamRow({
  children,
  colorKey,
  hasConnector,
}: {
  children: ReactNode;
  colorKey: Nullable<TimelineColorKey>;
  hasConnector: boolean;
}) {
  return (
    <div className="flex gap-3">
      <div className="flex w-3 flex-col items-center pt-4.5">
        <span
          aria-hidden
          className={cn(
            "size-3 shrink-0 rounded-full ring-4 ring-card",
            colorKey === null && "bg-border",
          )}
          style={colorKey === null ? undefined : markerStyle(colorKey)}
        />
        {hasConnector ? <span aria-hidden className="mt-1.5 w-px flex-1 bg-border" /> : null}
      </div>
      <div className="min-w-0 flex-1 pb-4">{children}</div>
    </div>
  );
}
