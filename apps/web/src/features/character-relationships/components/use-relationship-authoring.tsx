"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useRef, useState } from "react";

import { SpoilerEditBoundaryDialog } from "@/components/spoiler-edit-boundary-dialog";
import { useReleaseOrphanedHistorySentinel } from "@/hooks/use-close-guard";
import { assertNever } from "@/lib/assert-never";

import type {
  RelationshipBookDetails,
  RelationshipDeleteAction,
  RelationshipDeleteOptions,
  RelationshipDetailsOpener,
  RelationshipDetailsTarget,
  RelationshipEditAction,
  RelationshipRemoveBookDetailsAction,
} from "../model/relationship-adapter";
import type {
  RelationshipAuthoringContext,
  RelationshipEditorTarget,
} from "../model/relationship-authoring";
import type { RelationshipExistingAction } from "../model/relationship-existing-action";
import type { RelationshipEditorDialogProps } from "./relationship-editor-dialog";

import { focusedElement } from "../model/relationship-return-focus";
import { DeleteRelationshipDialog } from "./delete-relationship-dialog";
import { RelationshipEditorDialog } from "./relationship-editor-dialog";
import { RemoveRelationshipBookStateDialog } from "./remove-relationship-book-state-dialog";

export type RelationshipAuthoring = {
  actions: RelationshipAuthoringActions;
  dialogs: ReactNode;
  editReturningFocusTo: (request: RelationshipReturningEditRequest) => void;
};

export type RelationshipAuthoringActions = {
  onCreate: () => void;
  onDelete: RelationshipDeleteAction;
  onEdit: RelationshipEditAction;
  onRemoveBookDetails: RelationshipRemoveBookDetailsAction;
};

type AuthoringArgs = RelationshipAuthoringContext & {
  fallbackFocusRef?: RelationshipEditorDialogProps["fallbackFocusRef"];
  onManageRecords?: () => void;
  onOpenDetails?: RelationshipDetailsOpener;
};

type AuthoringDialog =
  | {
      kind: "delete";
      open: boolean;
      options?: RelationshipDeleteOptions;
      relationshipId: string;
      session: number;
    }
  | { kind: "editBoundary"; open: boolean; session: number; target: RelationshipEditTarget }
  | { kind: "editor"; open: boolean; session: number; target: RelationshipEditorTarget }
  | { kind: "removeBookState"; open: boolean; session: number; target: RemoveBookStateTarget };

type AuthoringDialogRequest =
  | { kind: "delete"; options?: RelationshipDeleteOptions; relationshipId: string }
  | { kind: "editBoundary"; target: RelationshipEditTarget }
  | { kind: "editor"; target: RelationshipEditorTarget }
  | { kind: "removeBookState"; target: RemoveBookStateTarget };

type EditorRequest = {
  returnFocusTo: Nullable<HTMLElement>;
  target: RelationshipEditorTarget;
};

type ExistingNavigation = {
  action: RelationshipExistingAction;
  onOpenDetails: RelationshipDetailsOpener;
};

type RelationshipEditRequest = {
  hasHiddenValues: boolean;
  target: RelationshipEditTarget;
};

type RelationshipEditTarget = Extract<RelationshipEditorTarget, { mode: "edit" }>;

type RelationshipReturningEditRequest = {
  hasHiddenValues: boolean;
  relationshipId: string;
  returnFocusTo: Nullable<HTMLElement>;
};

type RemoveBookStateTarget = RelationshipBookDetails & {
  relationshipId: string;
};

export function useRelationshipAuthoring(context: AuthoringArgs): RelationshipAuthoring {
  const [dialog, setDialog] = useState<Nullable<AuthoringDialog>>(null);
  const [editorOpener, setEditorOpener] = useState<Nullable<HTMLElement>>(null);
  const isBoundaryConfirmedRef = useRef(false);
  useReleaseOrphanedHistorySentinel();

  function openDialog(request: AuthoringDialogRequest) {
    setDialog((current) => ({ ...request, open: true, session: (current?.session ?? 0) + 1 }));
  }

  function closeDialog() {
    setDialog((current) => (current === null ? null : { ...current, open: false }));
  }

  function closeDialogSession(session: number) {
    setDialog((current) =>
      current === null || current.session !== session ? current : { ...current, open: false },
    );
  }

  function openEditor(target: RelationshipEditorTarget) {
    openDialog({ kind: "editor", target });
  }

  function openEditorReturningFocus({ returnFocusTo, target }: EditorRequest) {
    setEditorOpener(returnFocusTo);
    openEditor(target);
  }

  function requestEdit({ hasHiddenValues, target }: RelationshipEditRequest) {
    if (!hasHiddenValues) {
      openEditor(target);
      return;
    }
    isBoundaryConfirmedRef.current = false;
    openDialog({ kind: "editBoundary", target });
  }

  function editReturningFocusTo({
    hasHiddenValues,
    relationshipId,
    returnFocusTo,
  }: RelationshipReturningEditRequest) {
    setEditorOpener(returnFocusTo);
    requestEdit({ hasHiddenValues, target: { mode: "edit", relationshipId } });
  }

  function confirmEditBoundary() {
    if (dialog?.kind !== "editBoundary") return;
    isBoundaryConfirmedRef.current = true;
    openEditor({ ...dialog.target, isBoundaryConfirmed: true });
  }

  function returnFocusAfterEditBoundary(event: Event) {
    if (isBoundaryConfirmedRef.current) {
      event.preventDefault();
      isBoundaryConfirmedRef.current = false;
      return;
    }
    const target = editorOpener?.isConnected ? editorOpener : context.fallbackFocusRef?.current;
    if (!target?.isConnected) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
  }

  function openExisting({ action, onOpenDetails }: ExistingNavigation) {
    switch (action.kind) {
      case "addBookDetails":
        requestEdit({
          hasHiddenValues: action.hasHiddenValues,
          target: { bookId: action.bookId, mode: "edit", relationshipId: action.relationshipId },
        });
        return;
      case "editOwned":
        openEditor({ mode: "edit", relationshipId: action.relationshipId });
        return;
      case "manageRecords":
        if (context.onManageRecords === undefined) return;
        setEditorOpener(null);
        closeDialog();
        context.onManageRecords();
        return;
      case "openDetails":
        setEditorOpener(null);
        closeDialog();
        onOpenDetails({
          bookId: action.bookId,
          relationshipId: action.relationshipId,
          returnFocusTo: editorOpener,
        });
        return;
      default:
        assertNever(action);
    }
  }

  const { onOpenDetails } = context;
  const actions: RelationshipAuthoringActions = {
    onCreate: () =>
      openEditorReturningFocus({ returnFocusTo: focusedElement(), target: { mode: "create" } }),
    onDelete: (relationshipId, options) => openDialog({ kind: "delete", options, relationshipId }),
    onEdit: (relationshipId, { hasHiddenValues, returnFocusTo }) =>
      editReturningFocusTo({
        hasHiddenValues,
        relationshipId,
        returnFocusTo: returnFocusTo ?? focusedElement(),
      }),
    onRemoveBookDetails: (target) => openDialog({ kind: "removeBookState", target }),
  };
  const onOpenExisting =
    onOpenDetails === undefined
      ? undefined
      : (action: RelationshipExistingAction) => openExisting({ action, onOpenDetails });
  const onOpenCreatedDetails =
    onOpenDetails === undefined
      ? undefined
      : (target: RelationshipDetailsTarget) =>
          onOpenDetails({ ...target, returnFocusTo: target.returnFocusTo ?? editorOpener });

  function renderDialog(): ReactNode {
    if (dialog === null) return null;
    switch (dialog.kind) {
      case "delete":
        return (
          <DeleteRelationshipDialog
            key={dialog.session}
            onClose={closeDialog}
            onCloseAutoFocus={dialog.options?.onCloseAutoFocus}
            open={dialog.open}
            relationshipId={dialog.relationshipId}
          />
        );
      case "editBoundary":
        return (
          <SpoilerEditBoundaryDialog
            key={dialog.session}
            onCloseAutoFocus={returnFocusAfterEditBoundary}
            onConfirm={confirmEditBoundary}
            onOpenChange={(open) => {
              if (!open) closeDialogSession(dialog.session);
            }}
            open={dialog.open}
          />
        );
      case "editor":
        return (
          <RelationshipEditorDialog
            {...context}
            key={dialog.session}
            onClose={closeDialog}
            onManageCreated={(relationshipId) => openEditor({ mode: "edit", relationshipId })}
            onOpenDetails={onOpenCreatedDetails}
            onOpenExisting={onOpenExisting}
            open={dialog.open}
            returnFocusTo={editorOpener}
            target={dialog.target}
          />
        );
      case "removeBookState":
        return (
          <RemoveRelationshipBookStateDialog
            bookId={dialog.target.bookId}
            bookTitle={dialog.target.bookTitle}
            key={dialog.session}
            onClose={closeDialog}
            onRemoved={closeDialog}
            open={dialog.open}
            relationshipId={dialog.target.relationshipId}
          />
        );
      default:
        return assertNever(dialog);
    }
  }

  return {
    actions,
    dialogs: renderDialog(),
    editReturningFocusTo,
  };
}
