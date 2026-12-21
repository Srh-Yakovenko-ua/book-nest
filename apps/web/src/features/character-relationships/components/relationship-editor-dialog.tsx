"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCloseGuard } from "@/hooks/use-close-guard";

import type { RelationshipDetailsOpener } from "../model/relationship-adapter";
import type {
  RelationshipAuthoringContext,
  RelationshipDraftState,
  RelationshipEditorTarget,
} from "../model/relationship-authoring";
import type {
  RelationshipExistingAction,
  RelationshipExistingActionHandler,
  RelationshipExistingNavigation,
} from "../model/relationship-existing-action";

import { toRelationshipAuthoringSubject } from "../model/relationship-authoring";
import { focusFirstRelationshipControl } from "../model/relationship-editor-focus";
import { focusedElement } from "../model/relationship-return-focus";
import { RelationshipCreateForm } from "./relationship-create-form";
import { RelationshipEditContent } from "./relationship-edit-content";

const CLEAN_DRAFT: RelationshipDraftState = { isDirty: false, isPending: false };

const EDITOR_LAYOUT = {
  content:
    "flex h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl",
  header: "min-w-0 shrink-0 border-b border-border py-3 pr-14 pl-4 text-left sm:pl-6",
} as const;

export type RelationshipEditorDialogProps = RelationshipAuthoringContext & {
  fallbackFocusRef?: RefObject<Nullable<HTMLElement>>;
  onClose: () => void;
  onManageCreated?: (relationshipId: string) => void;
  onOpenDetails?: RelationshipDetailsOpener;
  onOpenExisting?: RelationshipExistingActionHandler;
  open: boolean;
  returnFocusTo?: Nullable<HTMLElement>;
  target: RelationshipEditorTarget;
};

export function RelationshipEditorDialog(props: RelationshipEditorDialogProps) {
  const {
    fallbackFocusRef,
    onClose,
    onManageCreated,
    onOpenDetails,
    onOpenExisting,
    open,
    returnFocusTo,
    target,
  } = props;
  const subject = toRelationshipAuthoringSubject(props);
  const t = useTranslations("relationships.editor");
  const tDiscardChanges = useTranslations("common.discardChanges");
  const [draft, setDraft] = useState<RelationshipDraftState>(CLEAN_DRAFT);
  const [existingAfterDiscard, setExistingAfterDiscard] =
    useState<Nullable<RelationshipExistingAction>>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const isEdit = target.mode === "edit";

  function focusDraft() {
    focusFirstRelationshipControl(contentRef.current);
  }

  const guard = useCloseGuard({
    focusFallback: focusDraft,
    guardHistory: true,
    isDirty: draft.isDirty,
    isOpen: open,
    isPending: draft.isPending,
    onClose,
    onLeave:
      existingAfterDiscard === null || onOpenExisting === undefined
        ? undefined
        : () => onOpenExisting(existingAfterDiscard),
  });

  function returnFocusToOpener(event: Event) {
    event.preventDefault();
    const wasUnmountedWhileOpen = open;
    if (wasUnmountedWhileOpen || focusedElement() !== null) return;
    const focusTarget = returnFocusTo?.isConnected ? returnFocusTo : fallbackFocusRef?.current;
    if (!focusTarget?.isConnected) return;
    focusTarget.focus({ preventScroll: true });
  }

  const openExisting =
    onOpenExisting === undefined
      ? undefined
      : ({ action, hasUnsavedDetails }: RelationshipExistingNavigation) => {
          if (draft.isPending) return;
          if (!hasUnsavedDetails) {
            onOpenExisting(action);
            return;
          }
          setExistingAfterDiscard(action);
          guard.requestClose();
        };

  return (
    <>
      <Dialog
        onOpenChange={(next) => {
          if (!next) guard.requestClose();
        }}
        open={open}
      >
        <DialogContent
          className={EDITOR_LAYOUT.content}
          closeLabel={t("actions.close")}
          onCloseAutoFocus={returnFocusToOpener}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            focusDraft();
          }}
          ref={contentRef}
        >
          <DialogHeader className={EDITOR_LAYOUT.header}>
            <DialogTitle>{isEdit ? t("editTitle") : t("createTitle")}</DialogTitle>
            <DialogDescription>
              {isEdit ? t("editDescription") : t("createDescription")}
            </DialogDescription>
          </DialogHeader>
          {target.mode === "create" ? (
            <RelationshipCreateForm
              onCancel={guard.requestClose}
              onDraftChange={setDraft}
              onManageCreated={onManageCreated}
              onOpenDetails={onOpenDetails}
              onOpenExisting={openExisting}
              onSaved={onClose}
              subject={subject}
            />
          ) : (
            <RelationshipEditContent
              onCancel={guard.requestClose}
              onDraftChange={setDraft}
              onSaved={onClose}
              presetBookId={target.bookId}
              relationshipId={target.relationshipId}
              subject={subject}
            />
          )}
        </DialogContent>
      </Dialog>

      <DiscardChangesDialog
        cancelLabel={tDiscardChanges("cancel")}
        confirmLabel={tDiscardChanges("confirm")}
        description={t("discard.description")}
        title={t("discard.title")}
        {...guard.discardDialog}
        onOpenChange={(isPromptOpen) => {
          guard.discardDialog.onOpenChange(isPromptOpen);
          if (!isPromptOpen) setExistingAfterDiscard(null);
        }}
      />
    </>
  );
}
