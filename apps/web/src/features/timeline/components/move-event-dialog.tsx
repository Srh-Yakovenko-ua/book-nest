"use client";

import type { Nullable, TimelineEventView, TimelineView } from "@app/shared";

import { TIMELINE_ERROR_CODES } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { FormBanner } from "@/components/form-banner";
import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { FormFieldLabel } from "@/components/form-field-label";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { HTTP_STATUS, isApiErrorCode, isApiErrorStatus } from "@/lib/api-errors";

import {
  refreshAfterTimelineEventMove,
  useMoveTimelineEvent,
} from "../api/use-move-timeline-event";
import { readTimelineEvent } from "../api/use-timeline-event";
import { markerStyle } from "../model/color-key";
import { eventMoveTargets } from "../model/event-move-targets";
import { useTimelineLineLabel } from "../model/timeline-line-label";
import { TimelineLineChip } from "./timeline-line-chip";

const TARGET_ERROR_ID = "move-event-target-error";

type MoveEventDialogProps = {
  bookId: string;
  event: Nullable<TimelineEventView>;
  onOpenChange: (open: boolean) => void;
  timelines: TimelineView[];
};

type MoveEventFormProps = FormDialogControls & {
  bookId: string;
  event: TimelineEventView;
  targets: TimelineView[];
};

type MoveFailure = { kind: "form"; message: string } | { kind: "target"; message: string };

export function MoveEventDialog({ bookId, event, onOpenChange, timelines }: MoveEventDialogProps) {
  const t = useTranslations("timeline.moveDialog");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open: event !== null });
  const targets = event === null ? [] : eventMoveTargets({ event, timelines });

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={t("description")}
      size="standard"
      title={t("title")}
    >
      {event !== null && targets.length > 0 ? (
        <MoveEventForm {...dialog.form} bookId={bookId} event={event} targets={targets} />
      ) : null}
      {event !== null && targets.length === 0 ? (
        <NoMoveTargets onClose={dialog.form.onCancel} />
      ) : null}
    </FormDialogFrame>
  );
}

function MoveEventForm({
  bookId,
  event,
  onCancel,
  onDone,
  onDraftChange,
  targets,
}: MoveEventFormProps) {
  const t = useTranslations("timeline.moveDialog");
  const tForm = useTranslations("common.form");
  const tToast = useTranslations("timeline.toast");
  const queryClient = useQueryClient();
  const moveEvent = useMoveTimelineEvent();
  const outcome = useSubmissionOutcome();
  const lineLabel = useTimelineLineLabel();
  const formRef = useRef<HTMLFormElement>(null);
  const [targetTimelineId, setTargetTimelineId] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<Nullable<MoveFailure>>(null);
  const latestTargetRef = useRef(targetTimelineId);
  const [movedEvent, setMovedEvent] = useState<Nullable<TimelineEventView>>(null);
  const currentEvent = movedEvent ?? event;
  const targetError = failure?.kind === "target" ? failure : undefined;

  useEffect(() => {
    latestTargetRef.current = targetTimelineId;
  }, [targetTimelineId]);

  useReportCloseGuardDraft(onDraftChange, {
    isDirty: targetTimelineId !== "",
    isPending: outcome.isBusy,
    isUnresolved: outcome.isUnresolved,
  });
  useInvalidFieldFocus({ attempt, containerRef: formRef, isBusy: outcome.isBusy });

  function toFailure(error: unknown): MoveFailure {
    if (isApiErrorCode(error, TIMELINE_ERROR_CODES.invalidTargetTimeline)) {
      return { kind: "target", message: tForm("errors.gone") };
    }
    if (isApiErrorCode(error, TIMELINE_ERROR_CODES.reorderConflict)) {
      return { kind: "form", message: tToast("reorderConflict") };
    }
    if (isApiErrorStatus(error, HTTP_STATUS.notFound)) {
      return { kind: "form", message: tForm("errors.gone") };
    }
    return { kind: "form", message: tForm("errors.fallback") };
  }

  function submit() {
    if (outcome.isUnresolved) return;
    setAttempt((count) => count + 1);
    if (targetTimelineId === "") {
      setFailure({ kind: "target", message: t("targetRequired") });
      return;
    }
    setFailure(null);
    let confirmed: Nullable<TimelineEventView> = null;
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFailure(toFailure(error));
        else toast.error(tToast("moveError"));
      },
      onSaved: ({ hasLaterInput, isMounted }) => {
        toast.success(tToast("moved"));
        if (!isMounted) return;
        if (hasLaterInput) setMovedEvent(confirmed);
        else onDone();
      },
      readInput: () => latestTargetRef.current,
      refreshVerified: () => refreshAfterTimelineEventMove(queryClient, { bookId }),
      verify: async () => {
        const stored = await readTimelineEvent({ eventId: event.id, projection: null });
        confirmed = stored;
        return stored.timelineId === targetTimelineId;
      },
      write: () =>
        moveEvent.mutateAsync({
          bookId,
          eventId: event.id,
          input: { expectedUpdatedAt: currentEvent.updatedAt, targetTimelineId },
        }),
    });
  }

  return (
    <FormDialogForm isBusy={outcome.isBusy} onSubmit={submit} ref={formRef}>
      <FormDialogBody>
        <div className="flex flex-col items-start gap-2">
          <span className="text-sm leading-none font-medium text-muted-foreground">
            {t("currentLabel")}
          </span>
          <TimelineLineChip
            colorKey={currentEvent.timelineColorKey}
            name={lineLabel.ofEvent(currentEvent)}
            size="compact"
          />
        </div>

        <div className="flex flex-col gap-2">
          <FormFieldLabel htmlFor="move-event-target" requirement="required">
            {t("targetLabel")}
          </FormFieldLabel>
          <Select
            onValueChange={(timelineId) => {
              setTargetTimelineId(timelineId);
              setFailure(null);
            }}
            value={targetTimelineId}
          >
            <SelectTrigger
              aria-describedby={targetError === undefined ? undefined : TARGET_ERROR_ID}
              aria-invalid={targetError !== undefined}
              aria-required
              className="h-10 w-full data-[size=default]:h-10 *:data-[slot=select-value]:*:line-clamp-1"
              id="move-event-target"
            >
              <SelectValue placeholder={t("targetPlaceholder")} />
            </SelectTrigger>
            <SelectContent className="max-h-64 max-w-(--radix-select-trigger-width)">
              {targets.map((timeline) => (
                <SelectItem key={timeline.id} value={timeline.id}>
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={markerStyle(timeline.colorKey)}
                  />
                  <span className="line-clamp-2 min-w-0">{lineLabel.ofLine(timeline)}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError error={targetError} id={TARGET_ERROR_ID} />
        </div>

        {failure?.kind === "form" ? (
          <FormBanner variant="error">{failure.message}</FormBanner>
        ) : null}
        {movedEvent !== null ? (
          <FormBanner variant="success">{tForm("laterInput")}</FormBanner>
        ) : null}
        <UnknownOutcomeNotice state={outcome.notice} />
      </FormDialogBody>
      <FormDialogFooter
        isBusy={outcome.isBusy}
        isSubmitDisabled={outcome.isUnresolved}
        onCancel={onCancel}
        submitLabel={t("confirm")}
      />
    </FormDialogForm>
  );
}

function NoMoveTargets({ onClose }: { onClose: () => void }) {
  const t = useTranslations("timeline.moveDialog");
  const tCommon = useTranslations("common");

  return (
    <FormDialogBody>
      <p className="text-sm text-muted-foreground">{t("noOtherLines")}</p>
      <Button
        className="min-h-11 self-end sm:min-h-10"
        onClick={onClose}
        type="button"
        variant="secondary"
      >
        {tCommon("close")}
      </Button>
    </FormDialogBody>
  );
}
