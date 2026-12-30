"use client";

import type {
  Nullable,
  TimelineEventDetailView,
  TimelineEventPreview,
  TimelineThreadStatus,
  TimelineView,
} from "@app/shared";
import type { ReactNode, RefCallback } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Spinner } from "@/components/spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type {
  EventGuardReason,
  TimelineEventGrants,
  TimelineGuardScope,
} from "../model/event-guard";
import type { TimelineProjection } from "../model/timeline-projection";

import { useTimelineEvent } from "../api/use-timeline-event";
import {
  eventVisibility,
  grantEventReveal,
  GUARD_REASON_LABEL_KEYS,
  isEventShown,
  revokeEventReveals,
  visibleThreadStatus,
} from "../model/event-guard";
import { eventMoveTargets } from "../model/event-move-targets";
import { eventTypeMeta } from "../model/event-type-meta";
import { useTimelineLineLabel } from "../model/timeline-line-label";
import { EventHideButton, GuardedEventGate } from "./event-reveal-controls";
import { TimelineImportanceChip } from "./timeline-importance-chip";
import { TimelineLineChip } from "./timeline-line-chip";

const DETAIL_STYLES = {
  sectionLabel: "font-sans text-xs font-semibold tracking-wide text-foreground uppercase",
} as const;

type EventDetailDialogProps = {
  eventId: Nullable<string>;
  guard: Nullable<TimelineGuardScope>;
  onDelete: (event: TimelineEventDetailView) => void;
  onEdit: (event: TimelineEventDetailView) => void;
  onHide: (eventId: string) => void;
  onMove: (event: TimelineEventDetailView) => void;
  onOpenChange: (open: boolean) => void;
  projection: TimelineProjection;
  revealSession: number;
  timelines: readonly TimelineView[];
};

export function EventDetailDialog({
  eventId,
  guard,
  onDelete,
  onEdit,
  onHide,
  onMove,
  onOpenChange,
  projection,
  revealSession,
  timelines,
}: EventDetailDialogProps) {
  const t = useTranslations("timeline");
  const [rootEventId, setRootEventId] = useState(eventId);
  const [seenRevealSession, setSeenRevealSession] = useState(revealSession);
  const [navigationStack, setNavigationStack] = useState<string[]>(
    eventId === null ? [] : [eventId],
  );
  const [revealedInDialog, setRevealedInDialog] = useState<TimelineEventGrants>(() => new Map());
  const focusesToggledControlRef = useRef(false);

  if (rootEventId !== eventId) {
    setRootEventId(eventId);
    setNavigationStack(eventId === null ? [] : [eventId]);
    setRevealedInDialog(new Map());
  }

  if (seenRevealSession !== revealSession) {
    setSeenRevealSession(revealSession);
    setRevealedInDialog(new Map());
  }

  const query = useTimelineEvent(navigationStack.at(-1) ?? null, projection);
  const event = query.data;
  const canGoBack = navigationStack.length > 1;
  const dialogScope: Nullable<TimelineGuardScope> =
    guard === null
      ? null
      : {
          ...guard,
          grants: {
            bulk: guard.grants.bulk,
            events: new Map([...guard.grants.events, ...revealedInDialog]),
          },
        };

  function goBack() {
    setNavigationStack((stack) => (stack.length > 1 ? stack.slice(0, -1) : stack));
  }

  function navigateTo(targetEventId: string) {
    setNavigationStack((stack) => [...stack, targetEventId]);
  }

  function revealInDialog(target: TimelineEventDetailView) {
    focusesToggledControlRef.current = true;
    setRevealedInDialog((current) => grantEventReveal({ event: target, grants: current }));
  }

  function hideInDialog(targetEventId: string) {
    focusesToggledControlRef.current = true;
    setRevealedInDialog((current) =>
      revokeEventReveals({ eventIds: new Set([targetEventId]), grants: current }),
    );
    onHide(targetEventId);
  }

  function focusToggledControl(element: Nullable<HTMLButtonElement>) {
    if (element === null || !focusesToggledControlRef.current) return;
    focusesToggledControlRef.current = false;
    element.focus();
  }

  function renderBody() {
    if (event === undefined || dialogScope === null) {
      return (
        <DialogPlaceholder
          isError={query.isError}
          onRetry={() => void query.refetch()}
          retryLabel={t("states.retry")}
          title={t(query.isError ? "states.errorText" : "states.loading")}
        />
      );
    }

    const visibility = eventVisibility({ event, scope: dialogScope });
    if (visibility.kind === "masked") {
      return (
        <GuardedEventBody
          canGoBack={canGoBack}
          onBack={goBack}
          onReveal={() => revealInDialog(event)}
          reason={visibility.reason}
          revealRef={focusToggledControl}
        />
      );
    }

    return (
      <EventDetailBody
        canGoBack={canGoBack}
        canMove={eventMoveTargets({ event, timelines }).length > 0}
        event={event}
        hide={
          visibility.kind === "revealed" && visibility.grant === "event"
            ? { onHide: () => hideInDialog(event.id), ref: focusToggledControl }
            : null
        }
        onBack={goBack}
        onDelete={onDelete}
        onEdit={onEdit}
        onMove={onMove}
        onNavigate={navigateTo}
        scope={dialogScope}
      />
    );
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={eventId !== null}>
      <DialogContent className="flex h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:h-auto sm:max-h-[86vh] sm:max-w-2xl">
        {renderBody()}
      </DialogContent>
    </Dialog>
  );
}

function BackButton({ canGoBack, onBack }: { canGoBack: boolean; onBack: () => void }) {
  const t = useTranslations("timeline");

  if (!canGoBack) return null;

  return (
    <Button className="-ml-2 self-start" onClick={onBack} size="sm" type="button" variant="ghost">
      <UiIcon name="arrow-left" size={14} />
      {t("detail.back")}
    </Button>
  );
}

function DialogPlaceholder({
  isError,
  onRetry,
  retryLabel,
  title,
}: {
  isError: boolean;
  onRetry: () => void;
  retryLabel: string;
  title: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <DialogTitle className="sr-only">{title}</DialogTitle>
      {isError ? (
        <UiIcon className="text-destructive" name="alert-circle" size={24} />
      ) : (
        <Spinner className="text-muted-foreground" size="lg" />
      )}
      <p className="text-sm text-muted-foreground">{title}</p>
      {isError ? (
        <Button onClick={onRetry} size="sm" variant="secondary">
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}

function EventDetailBody({
  canGoBack,
  canMove,
  event,
  hide,
  onBack,
  onDelete,
  onEdit,
  onMove,
  onNavigate,
  scope,
}: {
  canGoBack: boolean;
  canMove: boolean;
  event: TimelineEventDetailView;
  hide: Nullable<{ onHide: () => void; ref: RefCallback<HTMLButtonElement> }>;
  onBack: () => void;
  onDelete: (event: TimelineEventDetailView) => void;
  onEdit: (event: TimelineEventDetailView) => void;
  onMove: (event: TimelineEventDetailView) => void;
  onNavigate: (eventId: string) => void;
  scope: TimelineGuardScope;
}) {
  const t = useTranslations("timeline");
  const tType = useTranslations("timeline.eventType");
  const tForm = useTranslations("timeline.form");
  const lineLabel = useTimelineLineLabel();
  const typeMeta = eventTypeMeta(event.eventType);
  const isLinkShown = (preview: TimelineEventPreview) => isEventShown({ event: preview, scope });
  const resolvedBy =
    event.resolvedBy !== null && isLinkShown(event.resolvedBy) ? event.resolvedBy : null;
  const resolves = event.resolves.filter(isLinkShown);

  const contextItems = [
    { label: tForm("chapterLabel"), value: event.chapter },
    {
      label: tForm("pageLabel"),
      value: event.pageNumber === null ? null : String(event.pageNumber),
    },
    { label: tForm("storyTimeLabel"), value: event.storyTime },
    { label: tForm("locationLabel"), value: event.location },
  ].filter((item): item is { label: string; value: string } => item.value !== null);

  const relations = [
    ...event.relations.outgoing.map((entry) => ({
      entry,
      label: t(`relationType.${entry.relationType}`),
    })),
    ...event.relations.incoming.map((entry) => ({
      entry,
      label: t(`relationTypeInverse.${entry.relationType}`),
    })),
  ].filter(({ entry }) => isLinkShown(entry.event));

  return (
    <>
      <DialogHeader className="shrink-0 gap-2 border-b border-border px-5 pt-5 pr-14 pb-3 sm:px-6 sm:pr-14">
        <BackButton canGoBack={canGoBack} onBack={onBack} />
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-md bg-accent px-1.5 py-0.5 text-xs text-icon">
            <UiIcon name={typeMeta.icon} size={13} />
            {tType(event.eventType)}
          </span>
          <TimelineImportanceChip importance={event.importance} />
          <ThreadBadge status={visibleThreadStatus({ event, scope })} />
          {event.isSpoiler ? (
            <Badge variant="warning">
              <UiIcon name="eye-off" size={12} />
              {t("spoiler.label")}
            </Badge>
          ) : null}
          <TimelineLineChip
            colorKey={event.timelineColorKey}
            name={lineLabel.ofEvent(event)}
            size="compact"
          />
        </div>
        <DialogTitle>{event.title}</DialogTitle>
        {event.summary === null ? null : <DialogDescription>{event.summary}</DialogDescription>}
      </DialogHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-4 pb-3.5 sm:px-6">
        {contextItems.length === 0 ? null : (
          <section className="rounded-lg border border-border bg-secondary/30 px-2.5 py-3">
            <h3 className={DETAIL_STYLES.sectionLabel}>{t("detail.context")}</h3>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
              {contextItems.map((item) => (
                <div className="flex flex-col gap-0.5" key={item.label}>
                  <dt className="text-xs font-medium text-foreground-soft">{item.label}</dt>
                  <dd className="text-sm font-normal text-foreground">{item.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {event.description === null ? null : (
          <Field title={t("detail.description")}>
            <p className="text-sm leading-relaxed whitespace-pre-line text-foreground">
              {event.description}
            </p>
          </Field>
        )}

        {event.personalNote === null ? null : (
          <Field title={tForm("personalNoteLabel")}>
            <div className="flex gap-2.5 rounded-lg border border-accent-border bg-accent/40 p-3">
              <UiIcon aria-hidden className="mt-0.5 shrink-0 text-icon" name="note" size={15} />
              <p className="text-sm leading-relaxed whitespace-pre-line text-foreground">
                {event.personalNote}
              </p>
            </div>
          </Field>
        )}

        {resolvedBy === null ? null : (
          <Field title={t("thread.resolvedBy")}>
            <EventLinkRow event={resolvedBy} onNavigate={onNavigate} />
          </Field>
        )}

        {resolves.length === 0 ? null : (
          <Field title={t("detail.resolves")}>
            <div className="flex flex-col gap-1.5">
              {resolves.map((preview) => (
                <EventLinkRow event={preview} key={preview.id} onNavigate={onNavigate} />
              ))}
            </div>
          </Field>
        )}

        {relations.length === 0 ? null : (
          <Field title={t("detail.related")}>
            <div className="flex flex-col gap-1.5">
              {relations.map(({ entry, label }) => (
                <EventLinkRow
                  event={entry.event}
                  key={entry.id}
                  label={label}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </Field>
        )}
      </div>

      <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-border px-5 py-3 sm:flex-row sm:justify-end sm:px-6">
        {hide === null ? null : (
          <EventHideButton buttonRef={hide.ref} className="sm:mr-auto" onHide={hide.onHide} />
        )}
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
          <Button onClick={() => onDelete(event)} type="button" variant="destructive">
            <UiIcon name="trash" size={16} />
            {t("detail.delete")}
          </Button>
          {canMove ? (
            <Button onClick={() => onMove(event)} type="button" variant="secondary">
              <UiIcon name="swap" size={16} />
              {t("actions.moveToLine")}
            </Button>
          ) : null}
          <Button onClick={() => onEdit(event)} type="button">
            <UiIcon name="edit" size={16} />
            {t("detail.edit")}
          </Button>
        </div>
      </div>
    </>
  );
}

function EventLinkRow({
  event,
  label,
  onNavigate,
}: {
  event: TimelineEventPreview;
  label?: string;
  onNavigate: (eventId: string) => void;
}) {
  const t = useTranslations("timeline");
  const lineLabel = useTimelineLineLabel();

  return (
    <button
      className="flex w-full cursor-pointer flex-col gap-0.5 rounded-lg border border-border bg-card px-3 py-1.5 text-left transition-colors outline-none hover:border-accent-border hover:bg-secondary/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      onClick={() => onNavigate(event.id)}
      type="button"
    >
      {label === undefined ? null : <span className="text-xs text-muted-foreground">{label}</span>}
      <span className="flex items-center justify-between gap-2 text-sm text-foreground">
        <span className="truncate">{event.title}</span>
        <UiIcon
          aria-hidden
          className="shrink-0 text-muted-foreground"
          name="arrow-right"
          size={14}
        />
      </span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
        <span className="truncate">{lineLabel.ofEvent(event)}</span>
        {event.chapter === null ? null : <span className="truncate">{event.chapter}</span>}
        {event.pageNumber === null ? null : (
          <span className="tabular-nums">{t("list.page", { page: event.pageNumber })}</span>
        )}
      </span>
    </button>
  );
}

function Field({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className={DETAIL_STYLES.sectionLabel}>{title}</h3>
      {children}
    </section>
  );
}

function GuardedEventBody({
  canGoBack,
  onBack,
  onReveal,
  reason,
  revealRef,
}: {
  canGoBack: boolean;
  onBack: () => void;
  onReveal: () => void;
  reason: EventGuardReason;
  revealRef: RefCallback<HTMLButtonElement>;
}) {
  const t = useTranslations();

  return (
    <>
      <DialogHeader className="shrink-0 px-5 py-4 pr-14 sm:px-6 sm:pr-14">
        <BackButton canGoBack={canGoBack} onBack={onBack} />
        <DialogTitle className="sr-only">{t(GUARD_REASON_LABEL_KEYS[reason])}</DialogTitle>
      </DialogHeader>

      <div className="flex-1 px-5 pb-8 sm:px-6">
        <GuardedEventGate onReveal={onReveal} reason={reason} revealRef={revealRef} />
      </div>
    </>
  );
}

function ThreadBadge({ status }: { status: Nullable<TimelineThreadStatus> }) {
  const t = useTranslations("timeline.thread");
  if (status === null) return null;
  if (status === "open") {
    return (
      <Badge variant="warning">
        <UiIcon name="help-circle" size={12} />
        {t("open")}
      </Badge>
    );
  }
  return (
    <Badge variant="success">
      <UiIcon name="check-circle" size={12} />
      {t("resolved")}
    </Badge>
  );
}
