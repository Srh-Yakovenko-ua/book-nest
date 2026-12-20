"use client";

import type { ListDeletionPreview, ListDeletionRetainedGoals, Nullable } from "@app/shared";

import { LIST_ERROR_CODES } from "@app/shared";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";
import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import { ApiError } from "@/lib/http-client";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import { useDeleteList } from "../api/use-delete-list";
import { useListDeletionPreview } from "../api/use-list-deletion-preview";
import { useListDeletionFeedback } from "../model/use-list-deletion-feedback";

const GOALS_PATH = "/goals";

type DeleteListDialogProps = {
  list: { id: string; name: string };
  onDeleted: () => void;
  onOpenChange: (open: boolean) => void;
};

type DeletionBlock = { goalId: Nullable<string>; kind: "activeGoal" } | { kind: "unavailable" };

type SubmitFailure = { block: DeletionBlock; kind: "blocked" } | { kind: "rejected" };

export function DeleteListDialog({ list, onDeleted, onOpenChange }: DeleteListDialogProps) {
  const t = useTranslations("lists.manage.delete");
  const tCommon = useTranslations("common");
  const preview = useListDeletionPreview(list.id);
  const deleteList = useDeleteList();
  const feedback = useListDeletionFeedback();
  const [failure, setFailure] = useState<Nullable<SubmitFailure>>(null);

  const freshPreview = preview.isFetchedAfterMount ? preview.data : undefined;
  const block = currentBlock({ failure, preview: freshPreview });
  const retainedGoals =
    block === null && freshPreview?.eligibility === "eligible" ? freshPreview.retainedGoals : null;

  function blockedPhase(current: DeletionBlock): ConfirmationPhase {
    if (current.kind === "unavailable") return { kind: "blocked" };
    const href = current.goalId === null ? GOALS_PATH : `${GOALS_PATH}/${current.goalId}`;
    return { kind: "blocked", resolver: { href, label: t("viewGoal") } };
  }

  function resolvePhase(): ConfirmationPhase {
    if (block !== null) return blockedPhase(block);
    if (deleteList.isPending) return { kind: "pending" };
    const previewSettled = preview.isFetchedAfterMount && !preview.isFetching;
    if (preview.status === "error") {
      return previewSettled
        ? { kind: "preview-error", onRetryPreview: () => void preview.refetch() }
        : { kind: "preview-loading" };
    }
    if (freshPreview === undefined) return { kind: "preview-loading" };
    if (failure?.kind === "rejected") return { kind: "error", message: t("failed") };
    return { kind: "ready" };
  }

  function blockedDescription(current: DeletionBlock): string {
    return current.kind === "activeGoal" ? t("blockedActiveGoal") : t("blockedUnavailable");
  }

  async function confirm() {
    setFailure(null);
    const session = captureFeedbackSession();
    try {
      const receipt = await deleteList.mutateAsync(list.id);
      if (!isFeedbackSessionCurrent(session)) {
        onOpenChange(false);
        return;
      }
      feedback.announceListDeleted({ name: list.name, receipt, session });
      onDeleted();
    } catch (error) {
      const blockedBy = submitBlock(error);
      if (blockedBy !== null) {
        setFailure({ block: blockedBy, kind: "blocked" });
        return;
      }
      if (classifyMutationError(error).kind === "rejected") {
        setFailure({ kind: "rejected" });
        return;
      }
      showUnknownOutcome({
        description: tCommon("outcome.unknownDescription"),
        session,
        title: tCommon("outcome.unknownTitle"),
      });
      onOpenChange(false);
    }
  }

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirm")}
      description={block === null ? t("toTrash", { name: list.name }) : blockedDescription(block)}
      onConfirm={confirm}
      onOpenChange={onOpenChange}
      open
      pendingLabel={tCommon("pending.deleting")}
      phase={resolvePhase()}
      title={block === null ? t("title") : t("blockedTitle")}
    >
      {retainedGoals === null ? null : <RetainedGoalsNote goals={retainedGoals} />}
    </DestructiveConfirmation>
  );
}

function currentBlock({
  failure,
  preview,
}: {
  failure: Nullable<SubmitFailure>;
  preview: ListDeletionPreview | undefined;
}): Nullable<DeletionBlock> {
  if (failure?.kind === "blocked") return failure.block;
  if (preview === undefined) return null;
  return previewBlock(preview);
}

function previewBlock(preview: ListDeletionPreview): Nullable<DeletionBlock> {
  switch (preview.eligibility) {
    case "blocked":
      return { goalId: preview.activeGoalId, kind: "activeGoal" };
    case "eligible":
      return null;
    case "unavailable":
      return { kind: "unavailable" };
    default:
      return assertNever(preview);
  }
}

function RetainedGoalsNote({ goals }: { goals: ListDeletionRetainedGoals }) {
  const t = useTranslations("lists.manage.delete");
  const locale = useLocale();
  const parts = [
    ...(goals.completed > 0 ? [t("completedGoals", { count: goals.completed })] : []),
    ...(goals.expired > 0 ? [t("expiredGoals", { count: goals.expired })] : []),
    ...(goals.archived > 0 ? [t("archivedGoals", { count: goals.archived })] : []),
  ];
  if (parts.length === 0) return null;
  const summary = new Intl.ListFormat(locale, { type: "conjunction" }).format(parts);

  return (
    <p className="rounded-lg bg-secondary/50 px-3 py-2.5 text-sm text-muted-foreground">
      {t("retainedGoals", { goals: summary })}
    </p>
  );
}

function submitBlock(error: unknown): Nullable<DeletionBlock> {
  if (!(error instanceof ApiError)) return null;
  if (error.code === LIST_ERROR_CODES.deleteGoalStatusUnavailable) return { kind: "unavailable" };
  if (error.code !== LIST_ERROR_CODES.deleteActiveGoal) return null;
  const goalId = error.details?.goalId;
  return { goalId: typeof goalId === "string" ? goalId : null, kind: "activeGoal" };
}
