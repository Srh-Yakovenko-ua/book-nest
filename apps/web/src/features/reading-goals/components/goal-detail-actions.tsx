"use client";

import type { Nullable, ReadingGoalDetail } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";
import type { FeedbackSession } from "@/lib/recovery-feedback";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRouter } from "@/i18n/navigation";
import { classifyMutationError } from "@/lib/api-errors";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import { useArchiveGoal } from "../api/use-archive-goal";
import { useDeleteGoal } from "../api/use-delete-goal";
import { GoalFormDialog } from "./goal-form-dialog";

type GoalActionOpener = "inline" | "menu";

type GoalDestructiveAction = "archive" | "delete";

type GoalDetailActionsProps = {
  goal: ReadingGoalDetail;
};

export function GoalDetailActions({ goal }: GoalDetailActionsProps) {
  const t = useTranslations("goals.detail");
  const tToast = useTranslations("goals.toast");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const [failedAction, setFailedAction] = useState<Nullable<GoalDestructiveAction>>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const editOpenerRef = useRef<HTMLButtonElement>(null);
  const archiveOpenerRef = useRef<HTMLButtonElement>(null);
  const deleteOpenerRef = useRef<HTMLButtonElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const dialogOpenerRef = useRef<GoalActionOpener>("inline");

  const archiveGoal = useArchiveGoal();
  const deleteGoal = useDeleteGoal();

  const isArchived = goal.status === "archived";

  function openArchive(opener: GoalActionOpener) {
    dialogOpenerRef.current = opener;
    setArchiveOpen(true);
  }

  function openDelete(opener: GoalActionOpener) {
    dialogOpenerRef.current = opener;
    setDeleteOpen(true);
  }

  function returnFocusTo(inlineOpener: RefObject<Nullable<HTMLButtonElement>>) {
    const opener = dialogOpenerRef.current === "menu" ? menuTriggerRef : inlineOpener;
    dialogOpenerRef.current = "inline";
    opener.current?.focus();
  }

  function returnFocusAfterArchive(event: Event) {
    event.preventDefault();
    returnFocusTo(archiveGoal.isSuccess ? deleteOpenerRef : archiveOpenerRef);
  }

  function returnFocusAfterDelete(event: Event) {
    event.preventDefault();
    returnFocusTo(deleteOpenerRef);
  }

  function actionPhase({
    action,
    pending,
  }: {
    action: GoalDestructiveAction;
    pending: boolean;
  }): ConfirmationPhase {
    if (pending) return { kind: "pending" };
    if (failedAction === action) return { kind: "error", message: tToast("error") };
    return { kind: "ready" };
  }

  function settleFailure({
    action,
    error,
    session,
  }: {
    action: GoalDestructiveAction;
    error: unknown;
    session: FeedbackSession;
  }) {
    if (classifyMutationError(error).kind === "rejected") {
      setFailedAction(action);
      return;
    }
    showUnknownOutcome({
      description: tCommon("outcome.unknownDescription"),
      session,
      title: tCommon("outcome.unknownTitle"),
    });
    setArchiveOpen(false);
    setDeleteOpen(false);
  }

  async function handleArchive() {
    const session = captureFeedbackSession();
    setFailedAction(null);
    try {
      await archiveGoal.mutateAsync({ goalId: goal.id });
      if (isFeedbackSessionCurrent(session)) toast.success(tToast("archived"));
      setArchiveOpen(false);
    } catch (error) {
      settleFailure({ action: "archive", error, session });
    }
  }

  async function handleDelete() {
    const session = captureFeedbackSession();
    setFailedAction(null);
    try {
      await deleteGoal.mutateAsync({ goalId: goal.id });
      if (!isFeedbackSessionCurrent(session)) {
        setDeleteOpen(false);
        return;
      }
      toast.success(tToast("deleted"));
      router.replace("/goals");
    } catch (error) {
      settleFailure({ action: "delete", error, session });
    }
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-2">
        {isArchived ? null : (
          <>
            <Button onClick={() => setEditOpen(true)} ref={editOpenerRef} variant="secondary">
              <UiIcon name="edit" size={16} />
              {t("edit")}
            </Button>
            <Button
              className="max-sm:hidden"
              onClick={() => openArchive("inline")}
              ref={archiveOpenerRef}
              variant="secondary"
            >
              <UiIcon name="inbox" size={16} />
              {t("archive")}
            </Button>
          </>
        )}
        <Button
          className="max-sm:hidden"
          onClick={() => openDelete("inline")}
          ref={deleteOpenerRef}
          variant="destructive"
        >
          <UiIcon name="trash" size={16} />
          {t("delete")}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              aria-label={t("moreActions")}
              className="size-11 sm:hidden"
              ref={menuTriggerRef}
              size="icon"
              variant="secondary"
            >
              <UiIcon name="more" size={18} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-48"
            onCloseAutoFocus={(event) => {
              if (dialogOpenerRef.current === "menu") event.preventDefault();
            }}
          >
            {isArchived ? null : (
              <>
                <DropdownMenuItem onSelect={() => openArchive("menu")}>
                  <UiIcon name="inbox" size={16} />
                  {t("archive")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem onSelect={() => openDelete("menu")} variant="destructive">
              <UiIcon name="trash" size={16} />
              {t("delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {isArchived ? null : (
        <GoalFormDialog
          bookCount={goal.snapshotBookCount}
          listName={goal.list?.name ?? null}
          mode={{ goal, kind: "edit" }}
          onOpenChange={setEditOpen}
          open={editOpen}
          openerRef={editOpenerRef}
        />
      )}

      <DestructiveConfirmation
        actionVariant="default"
        cancelLabel={t("archiveDialog.cancel")}
        confirmLabel={t("archiveDialog.confirm")}
        description={t("archiveDialog.description")}
        onCloseAutoFocus={returnFocusAfterArchive}
        onConfirm={handleArchive}
        onOpenChange={(open) => {
          if (!open) setFailedAction(null);
          setArchiveOpen(open);
        }}
        open={archiveOpen}
        pendingLabel={t("archiveDialog.pending")}
        phase={actionPhase({ action: "archive", pending: archiveGoal.isPending })}
        title={t("archiveDialog.title")}
      />

      <DestructiveConfirmation
        cancelLabel={t("deleteDialog.cancel")}
        confirmLabel={t("deleteDialog.confirm")}
        description={t("deleteDialog.description")}
        onCloseAutoFocus={returnFocusAfterDelete}
        onConfirm={handleDelete}
        onOpenChange={(open) => {
          if (!open) setFailedAction(null);
          setDeleteOpen(open);
        }}
        open={deleteOpen}
        pendingLabel={tCommon("pending.deleting")}
        phase={actionPhase({ action: "delete", pending: deleteGoal.isPending })}
        title={t("deleteDialog.title")}
      />
    </>
  );
}
