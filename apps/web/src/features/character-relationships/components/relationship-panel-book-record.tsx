"use client";

import type { SafeBookStateView } from "@app/shared";

import { useTranslations } from "next-intl";

import { useRelationshipLabels } from "../model/use-relationship-labels";
import { RelationshipBookStateDescription } from "./relationship-book-state-description";
import { RelationshipStateBadges } from "./relationship-state-badges";

export type RelationshipPanelShownState = Pick<SafeBookStateView, "intensity" | "status">;

type RelationshipPanelBookRecordProps = {
  canRevealDescription: boolean;
  isRevealPending: boolean;
  onRevealDescription: (state: SafeBookStateView) => void;
  shownState: RelationshipPanelShownState;
  state: SafeBookStateView;
};

export function RelationshipPanelBookRecord({
  canRevealDescription,
  isRevealPending,
  onRevealDescription,
  shownState,
  state,
}: RelationshipPanelBookRecordProps) {
  const t = useTranslations("relationships.details.history");
  const labels = useRelationshipLabels();
  const introduced = labels.statePosition({ edge: "introduced", state });
  const ended = labels.statePosition({ edge: "ended", state });

  return (
    <>
      <div className="flex min-w-0 flex-col gap-0.5">
        {state.partNumber === null ? null : (
          <span className="text-xs font-medium text-muted-foreground">
            {t("part", { number: state.partNumber })}
          </span>
        )}
        <h4 className="text-sm font-semibold wrap-anywhere text-ink">{state.bookTitle}</h4>
      </div>

      {shownState.status === null && shownState.intensity === null ? null : (
        <ul className="flex flex-wrap gap-1.5">
          <RelationshipStateBadges state={shownState} />
        </ul>
      )}

      {introduced === null && ended === null ? null : (
        <div className="flex flex-col gap-0.5 text-xs wrap-anywhere text-muted-foreground">
          {introduced === null ? null : <p>{t("introduced", { position: introduced })}</p>}
          {ended === null ? null : <p>{t("ended", { position: ended })}</p>}
        </div>
      )}

      <RelationshipBookStateDescription
        canRevealDescription={canRevealDescription}
        isRevealPending={isRevealPending}
        onRevealDescription={onRevealDescription}
        state={state}
      />
    </>
  );
}
