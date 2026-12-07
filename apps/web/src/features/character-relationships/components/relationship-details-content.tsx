"use client";

import type {
  CharacterRelationshipSafeDetailsView,
  Nullable,
  SafeBookStateView,
} from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

import type { RelationshipActions } from "../model/relationship-adapter";
import type { RelationshipReveal, RelationshipRevealRequest } from "../model/relationship-reveal";
import type { RelationshipScope } from "../model/relationship-scope";
import type { RelationshipPanelParticipants } from "./relationship-panel-summary";

import { useRelationshipDetails } from "../api/use-relationship-details";
import { hasRelationshipActions } from "../model/relationship-adapter";
import {
  applyRelationshipRevealRequest,
  hasRelationshipReveal,
  RELATIONSHIP_NO_REVEAL,
} from "../model/relationship-reveal";
import {
  canRevealRelationshipDescription,
  toRelationshipFocusCharacterId,
} from "../model/relationship-scope";
import { RelationshipHistory } from "./relationship-history";
import { RelationshipPanelDetails } from "./relationship-panel-details";
import { RelationshipParticipants } from "./relationship-participants";
import { RelationshipRevealConfirmDialog } from "./relationship-reveal-confirm-dialog";
import { RelationshipStateBadges } from "./relationship-state-badges";
import { RelationshipTypeSection } from "./relationship-type-section";
import { RelationshipsErrorState } from "./relationships-error-state";

const DETAILS_LAYOUT = {
  panelActions:
    "sticky -bottom-4 z-10 -mx-4 mt-auto -mb-4 grid auto-cols-fr grid-flow-col gap-2 border-t border-border bg-card px-4 py-3",
  region: {
    dialog:
      "-mx-1 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto rounded-md px-1 pb-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
    panel: "flex flex-col gap-4",
  },
} as const;

export type RelationshipDetailsLayout = keyof typeof DETAILS_LAYOUT.region;

type RelationshipDetailsContentProps = {
  actions: RelationshipActions;
  layout?: RelationshipDetailsLayout;
  participants?: RelationshipPanelParticipants;
  relationshipId: string;
  scope: RelationshipScope;
  showSideRoles?: boolean;
};

type RevealConfirmation = {
  open: boolean;
  request: RelationshipRevealRequest;
};

export function RelationshipDetailsContent({
  actions,
  layout = "dialog",
  participants,
  relationshipId,
  scope,
  showSideRoles = false,
}: RelationshipDetailsContentProps) {
  const t = useTranslations("relationships.details");
  const [reveal, setReveal] = useState<RelationshipReveal>(RELATIONSHIP_NO_REVEAL);
  const [confirmation, setConfirmation] = useState<Nullable<RevealConfirmation>>(null);
  const isRevealing = hasRelationshipReveal(reveal);
  const base = useRelationshipDetails({ relationshipId, reveal: RELATIONSHIP_NO_REVEAL, scope });
  const revealed = useRelationshipDetails({ enabled: isRevealing, relationshipId, reveal, scope });

  if (base.isPending) return <RelationshipDetailsSkeleton label={t("loading")} layout={layout} />;
  if (base.isLoadingError) {
    if (isNotFound(base.error)) {
      return (
        <div className="flex flex-col items-center gap-2 py-6 text-center" role="status">
          <UiIcon className="text-muted-foreground" name="eye-off" size={24} />
          <p className="text-sm font-medium text-foreground">{t("notAvailable.title")}</p>
          <p className="text-xs text-muted-foreground">{t("notAvailable.description")}</p>
        </div>
      );
    }
    return (
      <RelationshipsErrorState
        description={t("error.description")}
        onRetry={() => void base.refetch()}
        retryLabel={t("error.retry")}
        title={t("error.title")}
      />
    );
  }

  const details = (isRevealing ? revealed.data : undefined) ?? base.data;
  const isRevealFetching = isRevealing && revealed.isFetching;
  const isTypeRevealPending = isRevealFetching && reveal.isTypeRevealed;
  const revealPendingStateId = isRevealFetching ? reveal.descriptionBookStateId : null;
  const { onDelete, onEdit } = actions;
  const isPanel = layout === "panel";
  const actionButtons = (
    <>
      {onEdit === undefined ? null : (
        <Button
          className="group-data-compact/panel:h-11"
          onClick={() => onEdit(relationshipId)}
          type="button"
          variant="secondary"
        >
          <UiIcon name="edit" size={16} />
          {t("actions.edit")}
        </Button>
      )}
      {onDelete === undefined ? null : (
        <Button
          className="group-data-compact/panel:h-11"
          onClick={() => onDelete(relationshipId)}
          type="button"
          variant="destructive"
        >
          <UiIcon name="trash" size={16} />
          {t("actions.delete")}
        </Button>
      )}
    </>
  );

  function requestReveal(request: RelationshipRevealRequest) {
    setConfirmation({ open: true, request });
  }

  function requestDescriptionReveal(state: SafeBookStateView) {
    requestReveal({ bookStateId: state.id, bookTitle: state.bookTitle, kind: "description" });
  }

  function confirmReveal(request: RelationshipRevealRequest) {
    setReveal((current) => applyRelationshipRevealRequest({ request, reveal: current }));
    setConfirmation((current) => (current === null ? null : { ...current, open: false }));
  }

  return (
    <>
      <div
        aria-label={t("title")}
        className={DETAILS_LAYOUT.region[layout]}
        role="region"
        tabIndex={isPanel ? undefined : 0}
      >
        {isPanel ? null : (
          <RelationshipParticipants
            edge={details.relationship}
            focusCharacterId={toRelationshipFocusCharacterId(scope)}
            size="dialog"
          />
        )}

        {isRevealing && revealed.isError ? (
          <div
            className="flex flex-col items-start gap-2 rounded-lg bg-error-soft p-3"
            role="alert"
          >
            <p className="text-sm text-error">
              {isNotFound(revealed.error) ? t("revealUnavailable") : t("revealError")}
            </p>
            {isNotFound(revealed.error) ? null : (
              <Button onClick={() => void revealed.refetch()} size="sm" variant="secondary">
                <UiIcon name="refresh" size={14} />
                {t("revealRetry")}
              </Button>
            )}
          </div>
        ) : null}

        {isPanel ? (
          <RelationshipPanelDetails
            canRevealDescription={canRevealRelationshipDescription(scope)}
            details={details}
            historyStates={toHistoryStates(details)}
            isTypeRevealPending={isTypeRevealPending}
            onRevealDescription={requestDescriptionReveal}
            onRevealType={() => requestReveal({ kind: "type" })}
            participants={participants}
            revealPendingStateId={revealPendingStateId}
            showSideRoles={showSideRoles}
            stateLabel={scope.kind === "book" ? t("stateInBook") : t("state")}
          />
        ) : (
          <>
            <RelationshipTypeSection
              focusCharacterId={toRelationshipFocusCharacterId(scope)}
              isRevealPending={isTypeRevealPending}
              onReveal={() => requestReveal({ kind: "type" })}
              relationship={details.relationship}
            />

            {details.effectiveState === null || details.effectiveState.status === null ? null : (
              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold text-ink">{t("state")}</h3>
                <ul className="flex flex-wrap gap-1.5">
                  <RelationshipStateBadges state={details.effectiveState} />
                </ul>
              </section>
            )}

            <RelationshipHistory
              canRevealDescription={canRevealRelationshipDescription(scope)}
              onRevealDescription={requestDescriptionReveal}
              revealPendingStateId={revealPendingStateId}
              states={toHistoryStates(details)}
            />
          </>
        )}
      </div>

      {hasRelationshipActions(actions) && isPanel ? (
        <div className={DETAILS_LAYOUT.panelActions}>{actionButtons}</div>
      ) : null}
      {hasRelationshipActions(actions) && !isPanel ? (
        <DialogFooter>{actionButtons}</DialogFooter>
      ) : null}

      {confirmation === null ? null : (
        <RelationshipRevealConfirmDialog
          onCancel={() =>
            setConfirmation((current) => (current === null ? null : { ...current, open: false }))
          }
          onConfirm={confirmReveal}
          open={confirmation.open}
          request={confirmation.request}
        />
      )}
    </>
  );
}

function isNotFound(error: unknown): boolean {
  return isApiErrorStatus(error, HTTP_STATUS.notFound);
}

function RelationshipDetailsSkeleton({
  label,
  layout,
}: {
  label: string;
  layout: RelationshipDetailsLayout;
}) {
  return (
    <div aria-busy className="flex flex-col gap-4" role="status">
      <span className="sr-only">{label}</span>
      {layout === "panel" ? null : (
        <div className="flex items-center gap-2">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-4 w-28" />
        </div>
      )}
      <Skeleton className="h-16 w-full rounded-lg" />
      <Skeleton className="h-24 w-full rounded-lg" />
    </div>
  );
}

function toHistoryStates(details: CharacterRelationshipSafeDetailsView): SafeBookStateView[] {
  if (details.history.length > 0) return details.history;
  return details.effectiveState === null ? [] : [details.effectiveState];
}
