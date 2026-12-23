"use client";

import type { Nullable } from "@app/shared";

import { useRef, useState } from "react";

import { focusFirstDialogField } from "@/lib/dialog-initial-focus";

import { CLEAN_CLOSE_GUARD_DRAFT, type CloseGuardDraft, useCloseGuard } from "./use-close-guard";

export type FormDialogControls = ReturnType<typeof useFormDialog>["form"];

type FormDialogOptions = {
  guardHistory?: boolean;
  onClose: () => void;
  onLeave?: () => void;
  open: boolean;
};

export function useFormDialog({ guardHistory, onClose, onLeave, open }: FormDialogOptions) {
  const contentRef = useRef<Nullable<HTMLDivElement>>(null);
  const [draft, setDraft] = useState<CloseGuardDraft>(CLEAN_CLOSE_GUARD_DRAFT);
  const reportDraft: (draft: CloseGuardDraft) => void = setDraft;
  const guard = useCloseGuard({
    ...draft,
    focusFallback: () => contentRef.current?.focus(),
    guardHistory,
    isOpen: open,
    onClose,
    onLeave,
  });

  return {
    form: {
      onCancel: guard.requestClose,
      onDone: guard.close,
      onDraftChange: reportDraft,
    },
    frame: {
      contentRef,
      discardDialog: guard.discardDialog,
      initialFocus: focusFirstDialogField,
      isBusy: draft.isPending,
      onRequestClose: guard.requestClose,
      open,
    },
    requestExit: guard.requestExit,
  };
}
