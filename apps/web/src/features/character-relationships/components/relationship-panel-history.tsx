"use client";

import type { Nullable, SafeBookStateView, SafeRelationshipEdgeView } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

import type { RelationshipPanelShownState } from "./relationship-panel-book-record";

import { toVisibleRelationshipStatus } from "../model/relationship-status-visibility";
import { RelationshipPanelBookRecord } from "./relationship-panel-book-record";

type RelationshipPanelHistoryProps = {
  canRevealDescription: boolean;
  currentState: Nullable<RelationshipPanelShownState>;
  onRevealDescription: (state: SafeBookStateView) => void;
  relationship: Pick<SafeRelationshipEdgeView, "type" | "typeHidden">;
  revealPendingStateId: Nullable<string>;
  states: readonly SafeBookStateView[];
};

export function RelationshipPanelHistory({
  canRevealDescription,
  currentState,
  onRevealDescription,
  relationship,
  revealPendingStateId,
  states,
}: RelationshipPanelHistoryProps) {
  const t = useTranslations("relationships.details.history");
  const [single] = states;

  function toShownState(state: SafeBookStateView): RelationshipPanelShownState {
    return {
      intensity: state.intensity,
      status: toVisibleRelationshipStatus({
        status: state.status,
        type: relationship.type,
        typeHidden: relationship.typeHidden,
      }),
    };
  }

  if (single === undefined) return null;

  if (states.length === 1) {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="flex items-center gap-2 font-heading text-base font-semibold text-ink">
          <UiIcon className="text-muted-foreground" name="book" size={16} />
          {t("bookHeading")}
        </h3>
        <div className="flex flex-col gap-2 rounded-xl border border-border p-3">
          <RelationshipPanelBookRecord
            canRevealDescription={canRevealDescription}
            isRevealPending={revealPendingStateId === single.id}
            onRevealDescription={onRevealDescription}
            shownState={omitCurrentValues({ current: currentState, shown: toShownState(single) })}
            state={single}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-heading text-base font-semibold text-ink">{t("timelineHeading")}</h3>
      <ol className="flex flex-col">
        {states.map((state, index) => {
          const isLast = index === states.length - 1;
          return (
            <li className="flex gap-3" key={state.id}>
              <span aria-hidden className="flex w-2.5 shrink-0 flex-col items-center">
                <span className="mt-1 size-2.5 shrink-0 rounded-full border-2 border-primary bg-card" />
                {isLast ? null : <span className="mt-1 w-px flex-1 bg-border" />}
              </span>
              <div className={cn("flex min-w-0 flex-1 flex-col gap-1.5", !isLast && "pb-5")}>
                <RelationshipPanelBookRecord
                  canRevealDescription={canRevealDescription}
                  isRevealPending={revealPendingStateId === state.id}
                  onRevealDescription={onRevealDescription}
                  shownState={toShownState(state)}
                  state={state}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function omitCurrentValues({
  current,
  shown,
}: {
  current: Nullable<RelationshipPanelShownState>;
  shown: RelationshipPanelShownState;
}): RelationshipPanelShownState {
  if (current === null) return shown;
  return {
    intensity: shown.intensity === current.intensity ? null : shown.intensity,
    status: shown.status === current.status ? null : shown.status,
  };
}
