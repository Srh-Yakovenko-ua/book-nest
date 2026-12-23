"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { FormDialogFrame } from "@/components/form-dialog-frame";
import {
  CLEAN_CLOSE_GUARD_DRAFT,
  type CloseGuardDraft,
  useCloseGuard,
} from "@/hooks/use-close-guard";

import type { RelationshipDetailsOpener } from "../model/relationship-adapter";
import type {
  RelationshipAuthoringContext,
  RelationshipEditorTarget,
} from "../model/relationship-authoring";
import type {
  RelationshipExistingActionHandler,
  RelationshipExistingNavigation,
} from "../model/relationship-existing-action";

import { toRelationshipAuthoringSubject } from "../model/relationship-authoring";
import { focusFirstRelationshipControl } from "../model/relationship-editor-focus";
import { focusedElement } from "../model/relationship-return-focus";
import { RelationshipCreateForm } from "./relationship-create-form";
import { RelationshipEditContent } from "./relationship-edit-content";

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
  const [draft, setDraft] = useState<CloseGuardDraft>(CLEAN_CLOSE_GUARD_DRAFT);
  const contentRef = useRef<Nullable<HTMLDivElement>>(null);
  const isEdit = target.mode === "edit";

  function focusDraft() {
    focusFirstRelationshipControl(contentRef.current);
  }

  const guard = useCloseGuard({
    ...draft,
    focusFallback: focusDraft,
    guardHistory: true,
    isOpen: open,
    onClose,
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
          guard.requestExit(() => onOpenExisting(action));
        };

  return (
    <FormDialogFrame
      contentRef={contentRef}
      description={isEdit ? t("editDescription") : t("createDescription")}
      discardDialog={guard.discardDialog}
      initialFocus={(event) => {
        event.preventDefault();
        focusDraft();
      }}
      isBusy={draft.isPending}
      onCloseAutoFocus={returnFocusToOpener}
      onRequestClose={guard.requestClose}
      open={open}
      size="long"
      title={isEdit ? t("editTitle") : t("createTitle")}
    >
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
          isBoundaryConfirmed={target.isBoundaryConfirmed === true}
          onCancel={guard.requestClose}
          onDraftChange={setDraft}
          onSaved={onClose}
          presetBookId={target.bookId}
          relationshipId={target.relationshipId}
          subject={subject}
        />
      )}
    </FormDialogFrame>
  );
}
