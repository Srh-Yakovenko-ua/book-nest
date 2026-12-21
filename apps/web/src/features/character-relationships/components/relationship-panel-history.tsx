"use client";

import type { Nullable, SafeBookStateView, SafeRelationshipEdgeView } from "@app/shared";

import { BookOpen } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

import type { RelationshipPanelShownState } from "./relationship-panel-book-record";

import { toVisibleRelationshipStatus } from "../model/relationship-status-visibility";
import { useRelationshipLabels } from "../model/use-relationship-labels";
import {
  hasRelationshipBookRecordDetails,
  RelationshipPanelBookRecord,
} from "./relationship-panel-book-record";

type RelationshipPanelHistoryProps = {
  canRevealDescription: boolean;
  currentState: Nullable<RelationshipPanelShownState>;
  onHideDescription?: () => void;
  onRevealDescription: (state: SafeBookStateView) => void;
  relationship: Pick<SafeRelationshipEdgeView, "type" | "typeHidden">;
  revealedStateId?: Nullable<string>;
  revealPendingStateId: Nullable<string>;
  states: readonly SafeBookStateView[];
};

export function RelationshipPanelHistory({
  canRevealDescription,
  currentState,
  onHideDescription,
  onRevealDescription,
  relationship,
  revealedStateId = null,
  revealPendingStateId,
  states,
}: RelationshipPanelHistoryProps) {
  const t = useTranslations("relationships.details.history");
  const labels = useRelationshipLabels();
  const [single] = states;

  function toShownState(state: SafeBookStateView): RelationshipPanelShownState {
    return {
      status: toVisibleRelationshipStatus({
        status: state.status,
        type: relationship.type,
        typeHidden: relationship.typeHidden,
      }),
    };
  }

  if (single === undefined) return null;

  if (states.length === 1) {
    const shownState = omitCurrentValues({ current: currentState, shown: toShownState(single) });
    const hasOnlyBook = !hasRelationshipBookRecordDetails({ labels, shownState, state: single });

    if (hasOnlyBook) {
      return (
        <section data-relationship-book-compact>
          <h3 className="sr-only">{t("bookHeading")}</h3>
          <p className="flex items-start gap-2 text-sm text-foreground">
            <BookOpen aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
              {single.partNumber === null ? null : (
                <span className="text-muted-foreground">
                  {t("part", { number: single.partNumber })}
                </span>
              )}
              <span className="min-w-0 wrap-anywhere">{single.bookTitle}</span>
            </span>
          </p>
        </section>
      );
    }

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
            onHideDescription={revealedStateId === single.id ? onHideDescription : undefined}
            onRevealDescription={onRevealDescription}
            shownState={shownState}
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
                  onHideDescription={revealedStateId === state.id ? onHideDescription : undefined}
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
    status: shown.status === current.status ? null : shown.status,
  };
}
