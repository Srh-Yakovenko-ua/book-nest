"use client";

import type { DeleteTimelineQuery, Nullable, TimelineView } from "@app/shared";

import { TIMELINE_ERROR_CODES, TimelineImpactChangedDetailsSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";
import type { FeedbackSession } from "@/lib/recovery-feedback";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";
import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import type { TimelineDeletionOutcome } from "../model/use-timeline-deletion-feedback";
import type { TimelineDeleteChoice } from "./delete-timeline-strategy-fields";

import { useDeleteTimeline } from "../api/use-delete-timeline";
import { useTimelineLineLabel } from "../model/timeline-line-label";
import { useTimelineDeletionFeedback } from "../model/use-timeline-deletion-feedback";
import { DeleteTimelineStrategyFields } from "./delete-timeline-strategy-fields";

type DeleteTimelineDialogProps = {
  bookId: string;
  onClose: () => void;
  onDeleted: (deletedTimelineId: string) => void;
  timeline: TimelineView;
  timelines: TimelineView[];
};

type SubmitState =
  | { kind: "blocked" }
  | { kind: "failed"; reason: "error" | "impactChanged" | "invalidTarget" }
  | { kind: "idle" };

const IDLE: SubmitState = { kind: "idle" };
const NO_CHOICE: TimelineDeleteChoice = { kind: "none" };

const INVALID_TARGET_CODES: readonly string[] = [
  TIMELINE_ERROR_CODES.invalidTargetTimeline,
  TIMELINE_ERROR_CODES.targetTimelineRequired,
];

export function DeleteTimelineDialog({
  bookId,
  onClose,
  onDeleted,
  timeline,
  timelines,
}: DeleteTimelineDialogProps) {
  const t = useTranslations("timeline.manage.deleteLine");
  const tCommon = useTranslations("common");
  const deleteTimeline = useDeleteTimeline();
  const { announceTimelineDeleted } = useTimelineDeletionFeedback();
  const lineLabel = useTimelineLineLabel();
  const timelineName = lineLabel.ofLine(timeline);
  const [eventCount, setEventCount] = useState(timeline.eventsCount);
  const [choice, setChoice] = useState<TimelineDeleteChoice>(NO_CHOICE);
  const [submitState, setSubmitState] = useState<SubmitState>(IDLE);

  const otherLines = timelines
    .filter((line) => line.id !== timeline.id)
    .sort((first, second) => first.position - second.position);
  const blocked = timeline.isDefault || submitState.kind === "blocked";

  function currentPhase(): ConfirmationPhase {
    if (blocked) return { kind: "blocked" };
    if (deleteTimeline.isPending) return { kind: "pending" };
    if (submitState.kind === "failed") {
      return { kind: "error", message: t(submitState.reason) };
    }
    return { kind: "ready" };
  }

  function deleteQuery(): Nullable<DeleteTimelineQuery> {
    if (eventCount === 0) return { expectedEventCount: 0 };
    switch (choice.kind) {
      case "delete":
        return choice.acknowledged ? { expectedEventCount: eventCount, strategy: "delete" } : null;
      case "move":
        return otherLines.some((line) => line.id === choice.targetTimelineId)
          ? {
              expectedEventCount: eventCount,
              strategy: "move",
              targetTimelineId: choice.targetTimelineId,
            }
          : null;
      case "none":
        return null;
      default:
        return assertNever(choice);
    }
  }

  function deletionOutcome(): TimelineDeletionOutcome {
    if (choice.kind !== "move") return { kind: "deleted" };
    const target = otherLines.find((line) => line.id === choice.targetTimelineId);
    return { kind: "moved", targetName: target === undefined ? "" : lineLabel.ofLine(target) };
  }

  function changeChoice(next: TimelineDeleteChoice) {
    setSubmitState(IDLE);
    setChoice(next);
  }

  function changeOpen(next: boolean) {
    if (!next) onClose();
  }

  function settleFailure({ error, session }: { error: unknown; session: FeedbackSession }) {
    const failure = classifyMutationError(error);
    if (failure.kind === "unknown") {
      onClose();
      showUnknownOutcome({
        description: tCommon("outcome.unknownDescription"),
        session,
        title: tCommon("outcome.unknownTitle"),
      });
      return;
    }
    const { code, details } = failure.error;
    if (code === TIMELINE_ERROR_CODES.defaultTimelineDelete) {
      setSubmitState({ kind: "blocked" });
      return;
    }
    if (code === TIMELINE_ERROR_CODES.impactChanged) {
      const fresh = TimelineImpactChangedDetailsSchema.safeParse(details);
      if (fresh.success) setEventCount(fresh.data.eventCount);
      setChoice(NO_CHOICE);
      setSubmitState({ kind: "failed", reason: "impactChanged" });
      return;
    }
    if (code !== undefined && INVALID_TARGET_CODES.includes(code)) {
      setChoice({ kind: "move", targetTimelineId: "" });
      setSubmitState({ kind: "failed", reason: "invalidTarget" });
      return;
    }
    setSubmitState({ kind: "failed", reason: "error" });
  }

  async function confirmDelete() {
    const query = deleteQuery();
    if (query === null) return;
    const outcome = deletionOutcome();
    const session = captureFeedbackSession();
    setSubmitState(IDLE);
    const receipt = await deleteTimeline
      .mutateAsync({ bookId, query, timelineId: timeline.id })
      .catch((error: unknown) => {
        settleFailure({ error, session });
        return null;
      });
    if (receipt === null) return;
    if (!isFeedbackSessionCurrent(session)) {
      onClose();
      return;
    }
    onDeleted(timeline.id);
    announceTimelineDeleted({ bookId, name: timelineName, outcome, receipt, session });
  }

  function description(): string {
    if (blocked) return t("blockedDescription", { name: timelineName });
    if (eventCount === 0) return t("emptyDescription", { name: timelineName });
    return t("eventsDescription", { count: eventCount, name: timelineName });
  }

  const showsStrategies = !blocked && eventCount > 0;

  return (
    <DestructiveConfirmation
      canConfirm={deleteQuery() !== null}
      confirmLabel={choice.kind === "move" ? t("confirmMove") : t("confirmDelete")}
      description={description()}
      onConfirm={confirmDelete}
      onOpenChange={changeOpen}
      open
      pendingLabel={tCommon("pending.deleting")}
      phase={currentPhase()}
      size={showsStrategies ? "impact" : "simple"}
      title={blocked ? t("blockedTitle") : t("title")}
    >
      {showsStrategies ? (
        <DeleteTimelineStrategyFields
          choice={choice}
          disabled={deleteTimeline.isPending}
          onChoiceChange={changeChoice}
          otherLines={otherLines}
        />
      ) : null}
    </DestructiveConfirmation>
  );
}
