"use client";

import type { Nullable, ReadingGoalResult, ReadingGoalView } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { useFormDialog } from "@/hooks/use-form-dialog";

import type { GoalFormMode } from "./goal-form";

import { GOAL_BOOK_COUNT_COPY, GoalForm } from "./goal-form";

type GoalFormDialogProps = {
  bookCount: number;
  listName: Nullable<string>;
  mode: GoalFormMode;
  onChangeList?: () => void;
  onCreated?: (goal: ReadingGoalView) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  openerRef: RefObject<HTMLButtonElement | null>;
};

type GoalFormExit = "changeList" | "close";

export function GoalFormDialog({
  bookCount,
  listName,
  mode,
  onChangeList,
  onCreated,
  onOpenChange,
  open,
  openerRef,
}: GoalFormDialogProps) {
  const t = useTranslations("goals.form");
  const exitRef = useRef<GoalFormExit>("close");
  const { form, frame } = useFormDialog({ onClose: leave, open });

  function leave() {
    if (exitRef.current === "changeList" && onChangeList !== undefined) {
      onChangeList();
      return;
    }
    onOpenChange(false);
  }

  function requestExit(exit: GoalFormExit) {
    exitRef.current = exit;
    form.onCancel();
  }

  function closeAfterSave(openCreated?: () => void) {
    exitRef.current = "close";
    form.onDone(openCreated);
  }

  return (
    <FormDialogFrame
      {...frame}
      description={
        <>
          {listName === null ? null : `${t("source", { name: listName })} · `}
          {t(GOAL_BOOK_COUNT_COPY[mode.kind].description, { count: bookCount })}
        </>
      }
      headerStart={
        onChangeList === undefined ? null : (
          <Button
            className="-mt-1 -ml-2.5 self-start"
            disabled={frame.isBusy}
            onClick={() => requestExit("changeList")}
            size="card"
            type="button"
            variant="ghost"
          >
            <UiIcon aria-hidden name="arrow-left" size={14} />
            {t("changeList")}
          </Button>
        )
      }
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (exitRef.current === "changeList") return;
        openerRef.current?.focus();
      }}
      onRequestClose={() => requestExit("close")}
      size="standard"
      title={mode.kind === "edit" ? t("editTitle") : t("title")}
    >
      <GoalForm
        bookCount={bookCount}
        listName={listName}
        mode={mode}
        onCancel={() => requestExit("close")}
        onCreated={onCreated}
        onDone={closeAfterSave}
        onDraftChange={form.onDraftChange}
      >
        {mode.kind === "create" && mode.previousOutcome !== null ? (
          <AutoArchiveHint previousOutcome={mode.previousOutcome} />
        ) : null}
      </GoalForm>
    </FormDialogFrame>
  );
}

function AutoArchiveHint({ previousOutcome }: { previousOutcome: ReadingGoalResult }) {
  const t = useTranslations("goals.form");

  return (
    <p className="flex items-start gap-2 rounded-md border border-info/30 bg-info-soft/60 px-3 py-2 text-xs leading-relaxed text-info">
      <UiIcon aria-hidden className="mt-px shrink-0" name="info" size={14} />
      <span>{t(`autoArchive.${previousOutcome}`)}</span>
    </p>
  );
}
