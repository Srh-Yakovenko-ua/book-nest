"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useState } from "react";

import { useReleaseOrphanedHistorySentinel } from "@/hooks/use-close-guard";
import { assertNever } from "@/lib/assert-never";

import type {
  RelationshipBookDetails,
  RelationshipDeleteAction,
  RelationshipDeleteOptions,
  RelationshipDetailsOpener,
  RelationshipDetailsTarget,
  RelationshipRemoveBookDetailsAction,
} from "../model/relationship-adapter";
import type {
  RelationshipAuthoringContext,
  RelationshipEditorTarget,
} from "../model/relationship-authoring";
import type {
  RelationshipExistingAction,
  RelationshipExistingActionHandler,
} from "../model/relationship-existing-action";
import type { RelationshipEditorDialogProps } from "./relationship-editor-dialog";

import { focusedElement } from "../model/relationship-return-focus";
import { DeleteRelationshipDialog } from "./delete-relationship-dialog";
import { RelationshipEditorDialog } from "./relationship-editor-dialog";
import { RemoveRelationshipBookStateDialog } from "./remove-relationship-book-state-dialog";

export type RelationshipAuthoring = {
  actions: RelationshipAuthoringActions;
  dialogs: ReactNode;
  editReturningFocusTo: (request: RelationshipEditRequest) => void;
};

export type RelationshipAuthoringActions = {
  onCreate: () => void;
  onDelete: RelationshipDeleteAction;
  onEdit: (relationshipId: string) => void;
  onRemoveBookDetails: RelationshipRemoveBookDetailsAction;
};

type AuthoringArgs = RelationshipAuthoringContext & {
  fallbackFocusRef?: RelationshipEditorDialogProps["fallbackFocusRef"];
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
  | { kind: "editor"; open: boolean; session: number; target: RelationshipEditorTarget }
  | { kind: "removeBookState"; open: boolean; session: number; target: RemoveBookStateTarget };

type AuthoringDialogRequest =
  | { kind: "delete"; options?: RelationshipDeleteOptions; relationshipId: string }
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
  relationshipId: string;
  returnFocusTo: Nullable<HTMLElement>;
};

type RemoveBookStateTarget = RelationshipBookDetails & {
  relationshipId: string;
};

export function useRelationshipAuthoring(context: AuthoringArgs): RelationshipAuthoring {
  const [dialog, setDialog] = useState<Nullable<AuthoringDialog>>(null);
  const [editorOpener, setEditorOpener] = useState<Nullable<HTMLElement>>(null);
  useReleaseOrphanedHistorySentinel();

  function openDialog(request: AuthoringDialogRequest) {
    setDialog((current) => ({ ...request, open: true, session: (current?.session ?? 0) + 1 }));
  }

  function closeDialog() {
    setDialog((current) => (current === null ? null : { ...current, open: false }));
  }

  function openEditor(target: RelationshipEditorTarget) {
    openDialog({ kind: "editor", target });
  }

  function openEditorReturningFocus({ returnFocusTo, target }: EditorRequest) {
    setEditorOpener(returnFocusTo);
    openEditor(target);
  }

  function openExisting({ action, onOpenDetails }: ExistingNavigation) {
    switch (action.kind) {
      case "addBookDetails":
        openEditor({ bookId: action.bookId, mode: "edit", relationshipId: action.relationshipId });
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
    onEdit: (relationshipId) =>
      openEditorReturningFocus({
        returnFocusTo: focusedElement(),
        target: { mode: "edit", relationshipId },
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

  return {
    actions,
    dialogs: renderDialog({
      closeDialog,
      context,
      dialog,
      editorOpener,
      onOpenDetails: onOpenCreatedDetails,
      onOpenExisting,
    }),
    editReturningFocusTo: ({ relationshipId, returnFocusTo }) =>
      openEditorReturningFocus({ returnFocusTo, target: { mode: "edit", relationshipId } }),
  };
}

function renderDialog({
  closeDialog,
  context,
  dialog,
  editorOpener,
  onOpenDetails,
  onOpenExisting,
}: {
  closeDialog: () => void;
  context: AuthoringArgs;
  dialog: Nullable<AuthoringDialog>;
  editorOpener: Nullable<HTMLElement>;
  onOpenDetails: RelationshipDetailsOpener | undefined;
  onOpenExisting: RelationshipExistingActionHandler | undefined;
}): ReactNode {
  if (dialog === null) return null;
  if (dialog.kind === "removeBookState") {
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
  }
  if (dialog.kind === "delete") {
    return (
      <DeleteRelationshipDialog
        key={dialog.session}
        onClose={closeDialog}
        onCloseAutoFocus={dialog.options?.onCloseAutoFocus}
        open={dialog.open}
        relationshipId={dialog.relationshipId}
      />
    );
  }
  return (
    <RelationshipEditorDialog
      {...context}
      key={dialog.session}
      onClose={closeDialog}
      onOpenDetails={onOpenDetails}
      onOpenExisting={onOpenExisting}
      open={dialog.open}
      returnFocusTo={editorOpener}
      target={dialog.target}
    />
  );
}
