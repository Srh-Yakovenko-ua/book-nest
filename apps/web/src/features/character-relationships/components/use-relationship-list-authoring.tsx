"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useState } from "react";

import type { RelationshipAction, RelationshipDetailsTarget } from "../model/relationship-adapter";
import type { RelationshipAuthoringContext } from "../model/relationship-authoring";
import type { RelationshipEditorDialogProps } from "./relationship-editor-dialog";
import type { RelationshipAuthoringActions } from "./use-relationship-authoring";

import { focusedElement } from "../model/relationship-return-focus";
import { narrowRelationshipScopeToBook, toRelationshipScopeKey } from "../model/relationship-scope";
import { RelationshipDetailsDialog } from "./relationship-details-dialog";
import { useRelationshipAuthoring } from "./use-relationship-authoring";

export type RelationshipListAuthoringActions = RelationshipAuthoringActions & {
  onOpen: RelationshipAction;
};

type DetailsDialogState = RelationshipDetailsTarget & {
  open: boolean;
};

type RelationshipListAuthoring = {
  actions: RelationshipListAuthoringActions;
  dialogs: ReactNode;
};

export function useRelationshipListAuthoring(
  context: RelationshipAuthoringContext & {
    fallbackFocusRef?: RelationshipEditorDialogProps["fallbackFocusRef"];
  },
): RelationshipListAuthoring {
  const [details, setDetails] = useState<Nullable<DetailsDialogState>>(null);
  const scopeKey = toRelationshipScopeKey(context.scope);
  const scopeIdentity = [scopeKey.kind, scopeKey.scopeId, scopeKey.contextBookId ?? ""].join(":");
  const [detailsScopeIdentity, setDetailsScopeIdentity] = useState(scopeIdentity);
  if (detailsScopeIdentity !== scopeIdentity) {
    setDetailsScopeIdentity(scopeIdentity);
    setDetails(null);
  }

  function openDetails(target: RelationshipDetailsTarget) {
    setDetails({ ...target, open: true });
  }

  function closeDetails() {
    setDetails((current) => (current === null ? null : { ...current, open: false }));
  }

  const authoring = useRelationshipAuthoring({ ...context, onOpenDetails: openDetails });
  const { onDelete } = authoring.actions;

  return {
    actions: {
      ...authoring.actions,
      onOpen: (relationshipId) =>
        openDetails({ bookId: null, relationshipId, returnFocusTo: focusedElement() }),
    },
    dialogs: (
      <>
        {authoring.dialogs}
        {details === null ? null : (
          <RelationshipDetailsDialog
            onClose={closeDetails}
            onDelete={(relationshipId) => {
              closeDetails();
              onDelete(relationshipId);
            }}
            onEdit={(relationshipId) => {
              closeDetails();
              authoring.editReturningFocusTo({
                relationshipId,
                returnFocusTo: details.returnFocusTo,
              });
            }}
            open={details.open}
            relationshipId={details.relationshipId}
            returnFocusTo={details.returnFocusTo}
            scope={narrowRelationshipScopeToBook({ bookId: details.bookId, scope: context.scope })}
          />
        )}
      </>
    ),
  };
}
