"use client";

import type { CharacterGraphNodeView, Nullable, SafeRelationshipEdgeView } from "@app/shared";

import { useTranslations } from "next-intl";

import { SpoilerGate } from "@/components/spoiler-gate";
import { cn } from "@/lib/utils";

import type { RelationshipPairSide } from "../model/use-relationship-pair-sides";
import type { RelationshipPanelShownState } from "./relationship-panel-book-record";

import { toRelationshipPairEdge } from "../model/relationship-pair-presentation";
import { toRelationshipRevealControl } from "../model/relationship-reveal";
import { useRelationshipPairLabel } from "../model/use-relationship-pair-label";
import { useRelationshipPairSides } from "../model/use-relationship-pair-sides";
import { RelationshipPanelCurrentState } from "./relationship-panel-current-state";
import { RelationshipRevealButton } from "./relationship-reveal-button";
import { GRAPH_PERSON_TONES } from "./workspace/graph-person-tones";

export type RelationshipPanelParticipants = {
  first: RelationshipPanelParticipant;
  second: RelationshipPanelParticipant;
};

type RelationshipPanelParticipant = Pick<CharacterGraphNodeView, "gender" | "id">;

type RelationshipPanelSummaryProps = {
  currentState: Nullable<RelationshipPanelShownState>;
  isRevealPending: boolean;
  onHide?: () => void;
  onReveal: () => void;
  participants?: RelationshipPanelParticipants;
  relationship: SafeRelationshipEdgeView;
  showSideRoles?: boolean;
  stateLabel: string;
};

export function RelationshipPanelSummary({
  currentState,
  isRevealPending,
  onHide,
  onReveal,
  participants,
  relationship,
  showSideRoles = false,
  stateLabel,
}: RelationshipPanelSummaryProps) {
  const t = useTranslations("relationships.details.type");
  const toPairLabel = useRelationshipPairLabel();
  const toPairSides = useRelationshipPairSides();

  if (relationship.typeHidden) {
    return (
      <>
        <SpoilerGate
          action={
            <RelationshipRevealButton
              action="show"
              control={toRelationshipRevealControl({ action: "show" })}
              isPending={isRevealPending}
              onClick={onReveal}
            >
              {t("reveal")}
            </RelationshipRevealButton>
          }
          description={t("hiddenDescription")}
          title={t("hiddenTitle")}
          variant="compact"
        />
        {currentState === null ? null : (
          <RelationshipPanelCurrentState
            label={stateLabel}
            placement="standalone"
            state={currentState}
          />
        )}
      </>
    );
  }

  const pair = toPairParticipants({ participants, relationship });
  const label = toPairLabel({
    edge: toRelationshipPairEdge(relationship),
    first: pair.first,
    second: pair.second,
  });
  const tone = GRAPH_PERSON_TONES[label.tone];
  const ToneIcon = tone.icon;
  const pairSides: readonly RelationshipPairSide[] = showSideRoles
    ? toPairSides({ edge: relationship, first: pair.first, second: pair.second })
    : [];
  const describedSides = pairSides.filter((side) => side.role !== null || side.note !== null);
  const nameOf = (participantId: string) =>
    participantId === relationship.source.id ? relationship.source.name : relationship.target.name;

  return (
    <section
      className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-3"
      data-relationship-summary
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className={cn("grid size-10 shrink-0 place-items-center rounded-full border", tone.chip)}
        >
          <ToneIcon className={cn("size-5", tone.iconColor)} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="font-heading text-lg leading-snug font-semibold wrap-anywhere text-ink">
            {label.title}
          </h3>
          {label.category === null ? null : (
            <p className="text-sm text-muted-foreground">{label.category}</p>
          )}
        </div>
        {onHide === undefined ? null : (
          <RelationshipRevealButton
            action="hide"
            control={toRelationshipRevealControl({ action: "hide" })}
            onClick={onHide}
          >
            {t("hide")}
          </RelationshipRevealButton>
        )}
      </div>

      {describedSides.length === 0 ? null : (
        <dl
          className="flex flex-col gap-2 border-t border-border pt-3"
          data-relationship-summary-sides
        >
          {describedSides.map((side) => (
            <div className="flex min-w-0 flex-col gap-0.5" key={side.participantId}>
              <dt className="text-xs wrap-anywhere text-muted-foreground">
                {nameOf(side.participantId)}
              </dt>
              {side.role === null ? null : (
                <dd className="text-sm font-medium wrap-anywhere text-ink">{side.role}</dd>
              )}
              {side.note === null ? null : (
                <dd className="text-sm wrap-anywhere text-foreground">{side.note}</dd>
              )}
            </div>
          ))}
        </dl>
      )}

      {currentState === null ? null : (
        <RelationshipPanelCurrentState
          label={stateLabel}
          placement="cardFooter"
          state={currentState}
        />
      )}
    </section>
  );
}

function toPairParticipants({
  participants,
  relationship,
}: {
  participants: RelationshipPanelParticipants | undefined;
  relationship: SafeRelationshipEdgeView;
}): RelationshipPanelParticipants {
  const { source, target } = relationship;
  const sourceFirst = { first: { id: source.id }, second: { id: target.id } };
  if (participants === undefined) return sourceFirst;
  const { first, second } = participants;
  const isSamePair =
    (first.id === source.id && second.id === target.id) ||
    (first.id === target.id && second.id === source.id);
  return isSamePair ? participants : sourceFirst;
}
