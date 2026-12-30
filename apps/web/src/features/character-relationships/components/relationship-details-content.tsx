"use client";

import type {
  CharacterRelationshipSafeDetailsView,
  Nullable,
  SafeBookStateView,
} from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";

import type { RelationshipActions } from "../model/relationship-adapter";
import type { RelationshipReveal, RelationshipRevealControl } from "../model/relationship-reveal";
import type { RelationshipScope } from "../model/relationship-scope";
import type { RelationshipPanelParticipants } from "./relationship-panel-summary";

import { useRelationshipDetails } from "../api/use-relationship-details";
import { hasRelationshipActions } from "../model/relationship-adapter";
import {
  hasRelationshipHiddenValues,
  mergeRelationshipReveal,
  RELATIONSHIP_REVEAL,
  toDescriptionReveal,
  toRelationshipRevealControl,
} from "../model/relationship-reveal";
import {
  canRevealRelationshipDescription,
  toRelationshipFocusCharacterId,
} from "../model/relationship-scope";
import { RelationshipHistory } from "./relationship-history";
import { RelationshipPanelDetails } from "./relationship-panel-details";
import { RelationshipParticipants } from "./relationship-participants";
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

type RevealAnnouncement = "concealed" | "revealed";

export function RelationshipDetailsContent({
  actions,
  layout = "dialog",
  participants,
  relationshipId,
  scope,
  showSideRoles = false,
}: RelationshipDetailsContentProps) {
  const t = useTranslations("relationships.details");
  const tSpoiler = useTranslations("common.spoiler");
  const [reveal, setReveal] = useState<RelationshipReveal>(RELATIONSHIP_REVEAL.none);
  const [announcement, setAnnouncement] = useState<Nullable<RevealAnnouncement>>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<Nullable<RelationshipRevealControl>>(null);
  const base = useRelationshipDetails({
    relationshipId,
    reveal: RELATIONSHIP_REVEAL.none,
    scope,
  });
  const typeReveal = useRelationshipDetails({
    enabled: reveal.isTypeRevealed,
    relationshipId,
    reveal: RELATIONSHIP_REVEAL.type,
    scope,
  });
  const descriptionReveal = useRelationshipDetails({
    enabled: reveal.descriptionBookStateId !== null,
    relationshipId,
    reveal: toDescriptionReveal(reveal.descriptionBookStateId),
    scope,
  });

  useEffect(() => {
    const control = pendingFocusRef.current;
    if (control === null) return;
    const target = regionRef.current?.querySelector<HTMLElement>(
      `[${RELATIONSHIP_REVEAL.controlAttribute}="${control}"]`,
    );
    if (target === null || target === undefined) return;
    pendingFocusRef.current = null;
    target.focus();
  });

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

  const descriptionStateId = reveal.descriptionBookStateId;
  const revealedType = reveal.isTypeRevealed ? (typeReveal.data ?? null) : null;
  const revealedDescription =
    descriptionStateId === null || descriptionReveal.data === undefined
      ? null
      : { bookStateId: descriptionStateId, details: descriptionReveal.data };
  const details = mergeRelationshipReveal({
    base: base.data,
    description: revealedDescription,
    type: revealedType,
  });
  const isTypeShownByReveal = revealedType !== null && !revealedType.relationship.typeHidden;
  const isTypeRevealPending = reveal.isTypeRevealed && typeReveal.isFetching;
  const revealPendingStateId = descriptionReveal.isFetching ? descriptionStateId : null;
  const revealedStateId = revealedDescription === null ? null : descriptionStateId;
  const activeReveals = [
    reveal.isTypeRevealed ? typeReveal : null,
    descriptionStateId === null ? null : descriptionReveal,
  ].flatMap((query) => (query === null ? [] : [query]));
  const failedReveal = activeReveals.find((query) => query.isError && !query.isFetching);
  const isRevealPending = isTypeRevealPending || revealPendingStateId !== null;
  const { onDelete, onEdit } = actions;
  const isPanel = layout === "panel";
  const actionButtons = (
    <>
      {onEdit === undefined ? null : (
        <Button
          className="group-data-compact/panel:h-11"
          onClick={() =>
            onEdit(relationshipId, { hasHiddenValues: hasRelationshipHiddenValues(details) })
          }
          size="card"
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
          size="card"
          type="button"
          variant="destructive"
        >
          <UiIcon name="trash" size={16} />
          {t("actions.delete")}
        </Button>
      )}
    </>
  );

  function revealType() {
    pendingFocusRef.current = toRelationshipRevealControl({ action: "hide" });
    setAnnouncement("revealed");
    if (reveal.isTypeRevealed) {
      void typeReveal.refetch();
      return;
    }
    setReveal((current) => ({ ...current, isTypeRevealed: true }));
  }

  function hideType() {
    pendingFocusRef.current = toRelationshipRevealControl({ action: "show" });
    setAnnouncement("concealed");
    setReveal((current) => ({ ...current, isTypeRevealed: false }));
  }

  function revealDescription(state: SafeBookStateView) {
    pendingFocusRef.current = toRelationshipRevealControl({ action: "hide", stateId: state.id });
    setAnnouncement("revealed");
    if (descriptionStateId === state.id) {
      void descriptionReveal.refetch();
      return;
    }
    setReveal((current) => ({ ...current, descriptionBookStateId: state.id }));
  }

  function hideDescription() {
    if (descriptionStateId !== null) {
      pendingFocusRef.current = toRelationshipRevealControl({
        action: "show",
        stateId: descriptionStateId,
      });
    }
    setAnnouncement("concealed");
    setReveal((current) => ({ ...current, descriptionBookStateId: null }));
  }

  return (
    <>
      <div
        aria-label={t("title")}
        className={DETAILS_LAYOUT.region[layout]}
        ref={regionRef}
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

        {failedReveal === undefined ? null : (
          <div
            className="flex flex-col items-start gap-2 rounded-lg bg-error-soft p-3"
            role="alert"
          >
            <p className="text-sm text-error">
              {isNotFound(failedReveal.error) ? t("revealUnavailable") : t("revealError")}
            </p>
            {isNotFound(failedReveal.error) ? null : (
              <Button onClick={() => void failedReveal.refetch()} size="sm" variant="secondary">
                <UiIcon name="refresh" size={14} />
                {t("revealRetry")}
              </Button>
            )}
          </div>
        )}

        {isPanel ? (
          <RelationshipPanelDetails
            canRevealDescription={canRevealRelationshipDescription(scope)}
            details={details}
            historyStates={toHistoryStates(details)}
            isTypeRevealPending={isTypeRevealPending}
            onHideDescription={hideDescription}
            onHideType={isTypeShownByReveal ? hideType : undefined}
            onRevealDescription={revealDescription}
            onRevealType={revealType}
            participants={participants}
            revealedStateId={revealedStateId}
            revealPendingStateId={revealPendingStateId}
            showSideRoles={showSideRoles}
            stateLabel={scope.kind === "book" ? t("stateInBook") : t("state")}
          />
        ) : (
          <>
            <RelationshipTypeSection
              focusCharacterId={toRelationshipFocusCharacterId(scope)}
              isRevealPending={isTypeRevealPending}
              onHide={isTypeShownByReveal ? hideType : undefined}
              onReveal={revealType}
              relationship={details.relationship}
            />

            {details.effectiveState === null || details.effectiveState.status === null ? null : (
              <section className="flex flex-col gap-2">
                <h3 className="font-sans text-base font-semibold text-ink">{t("state")}</h3>
                <ul className="flex flex-wrap gap-1.5">
                  <RelationshipStateBadges state={details.effectiveState} />
                </ul>
              </section>
            )}

            <RelationshipHistory
              canRevealDescription={canRevealRelationshipDescription(scope)}
              onHideDescription={hideDescription}
              onRevealDescription={revealDescription}
              revealedStateId={revealedStateId}
              revealPendingStateId={revealPendingStateId}
              states={toHistoryStates(details)}
            />
          </>
        )}

        <p aria-live="polite" className="sr-only" role="status">
          {announcement === null || isRevealPending || failedReveal !== undefined
            ? null
            : tSpoiler(announcement)}
        </p>
      </div>

      {hasRelationshipActions(actions) && isPanel ? (
        <div className={DETAILS_LAYOUT.panelActions}>{actionButtons}</div>
      ) : null}
      {hasRelationshipActions(actions) && !isPanel ? (
        <DialogFooter>{actionButtons}</DialogFooter>
      ) : null}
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
