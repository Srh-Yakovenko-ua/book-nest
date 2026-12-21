"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useEffect, useId, useRef, useState } from "react";

import type {
  RelationshipAction,
  RelationshipDeleteOptions,
  RelationshipDetailsTarget,
} from "../model/relationship-adapter";
import type { RelationshipAuthoringContext } from "../model/relationship-authoring";
import type { RelationshipOwnerManagement } from "../model/relationship-owner";
import type { RelationshipEditorDialogProps } from "./relationship-editor-dialog";
import type { RelationshipAuthoringActions } from "./use-relationship-authoring";

import { toOwnedRelationshipAnchor } from "../model/relationship-owner";
import { focusedElement } from "../model/relationship-return-focus";
import { narrowRelationshipScopeToBook, toRelationshipScopeKey } from "../model/relationship-scope";
import { RelationshipDetailsDialog } from "./relationship-details-dialog";
import { RelationshipOwnerConsentDialog } from "./relationship-owner-consent-dialog";
import { useRelationshipAuthoring } from "./use-relationship-authoring";

export type RelationshipListAuthoringActions = RelationshipAuthoringActions & {
  onOpen: RelationshipAction;
  ownerManagement?: RelationshipOwnerManagement;
};

type DetailsDialogState = RelationshipDetailsTarget & {
  open: boolean;
};

type OwnerPhase = "consent" | "owner" | "reader";

type RelationshipListAuthoring = {
  actions: RelationshipListAuthoringActions;
  dialogs: ReactNode;
};

type RelationshipListAuthoringContext = RelationshipAuthoringContext & {
  fallbackFocusRef?: RelationshipEditorDialogProps["fallbackFocusRef"];
  onDeleteCloseAutoFocus?: RelationshipDeleteOptions["onCloseAutoFocus"];
};

export function useRelationshipListAuthoring({
  onDeleteCloseAutoFocus,
  ...context
}: RelationshipListAuthoringContext): RelationshipListAuthoring {
  const [details, setDetails] = useState<Nullable<DetailsDialogState>>(null);
  const [ownerPhase, setOwnerPhase] = useState<OwnerPhase>("reader");
  const manageButtonId = useId();
  const isConsentConfirmedRef = useRef(false);
  const isManageFocusPendingRef = useRef(false);
  const scopeKey = toRelationshipScopeKey(context.scope);
  const scopeIdentity = [scopeKey.kind, scopeKey.scopeId, scopeKey.contextBookId ?? ""].join(":");
  const [detailsScopeIdentity, setDetailsScopeIdentity] = useState(scopeIdentity);
  if (detailsScopeIdentity !== scopeIdentity) {
    setDetailsScopeIdentity(scopeIdentity);
    setDetails(null);
    setOwnerPhase("reader");
  }
  const ownerAnchor = toOwnedRelationshipAnchor(context.scope);

  useEffect(() => {
    if (!isManageFocusPendingRef.current) return;
    const manageButton = document.getElementById(manageButtonId);
    if (manageButton === null) return;
    isManageFocusPendingRef.current = false;
    manageButton.focus({ preventScroll: true });
  });

  function openDetails(target: RelationshipDetailsTarget) {
    setDetails({ ...target, open: true });
  }

  function closeDetails() {
    setDetails((current) => (current === null ? null : { ...current, open: false }));
  }

  function requestOwnerView() {
    if (ownerPhase === "owner") return;
    isConsentConfirmedRef.current = false;
    setOwnerPhase("consent");
  }

  function confirmOwnerView() {
    isConsentConfirmedRef.current = true;
    setOwnerPhase("owner");
  }

  function closeConsent(open: boolean) {
    if (open) return;
    setOwnerPhase((current) => (current === "consent" ? "reader" : current));
  }

  function returnFocusAfterConsent(event: Event) {
    event.preventDefault();
    if (isConsentConfirmedRef.current) {
      isConsentConfirmedRef.current = false;
      return;
    }
    document.getElementById(manageButtonId)?.focus({ preventScroll: true });
  }

  function returnToReaderView() {
    isManageFocusPendingRef.current = true;
    setOwnerPhase("reader");
  }

  const authoring = useRelationshipAuthoring({
    ...context,
    onManageRecords: ownerAnchor === null ? undefined : requestOwnerView,
    onOpenDetails: openDetails,
  });
  const { onDelete } = authoring.actions;
  const defaultDeleteOptions: RelationshipDeleteOptions | undefined =
    onDeleteCloseAutoFocus === undefined ? undefined : { onCloseAutoFocus: onDeleteCloseAutoFocus };

  function deleteReturningFocusTo({
    relationshipId,
    returnFocusTo,
  }: Pick<RelationshipDetailsTarget, "relationshipId" | "returnFocusTo">) {
    onDelete(relationshipId, {
      onCloseAutoFocus: (event) => {
        if (!returnFocusTo?.isConnected) {
          onDeleteCloseAutoFocus?.(event);
          return;
        }
        event.preventDefault();
        returnFocusTo.focus({ preventScroll: true });
      },
    });
  }

  return {
    actions: {
      ...authoring.actions,
      onDelete: (relationshipId, options = defaultDeleteOptions) =>
        onDelete(relationshipId, options),
      onOpen: (relationshipId) =>
        openDetails({ bookId: null, relationshipId, returnFocusTo: focusedElement() }),
      ownerManagement:
        ownerAnchor === null
          ? undefined
          : {
              anchor: ownerAnchor,
              isActive: ownerPhase === "owner",
              manageButtonId,
              onManage: requestOwnerView,
              onReturn: returnToReaderView,
            },
    },
    dialogs: (
      <>
        {authoring.dialogs}
        {ownerAnchor === null ? null : (
          <RelationshipOwnerConsentDialog
            onCloseAutoFocus={returnFocusAfterConsent}
            onConfirm={confirmOwnerView}
            onOpenChange={closeConsent}
            open={ownerPhase === "consent"}
          />
        )}
        {details === null ? null : (
          <RelationshipDetailsDialog
            onClose={closeDetails}
            onDelete={(relationshipId) => {
              closeDetails();
              deleteReturningFocusTo({ relationshipId, returnFocusTo: details.returnFocusTo });
            }}
            onEdit={(relationshipId, { hasHiddenValues }) => {
              closeDetails();
              authoring.editReturningFocusTo({
                hasHiddenValues,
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
