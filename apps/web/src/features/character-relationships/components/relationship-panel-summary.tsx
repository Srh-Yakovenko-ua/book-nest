"use client";

import type { CharacterGraphNodeView, Nullable, SafeRelationshipEdgeView } from "@app/shared";

import { useTranslations } from "next-intl";

import { SpoilerGate } from "@/components/spoiler-gate";
import { cn } from "@/lib/utils";

import type { RelationshipPairRoleLabel } from "../model/use-relationship-pair-label";

import { toRelationshipPairEdge } from "../model/relationship-pair-presentation";
import { useRelationshipPairLabel } from "../model/use-relationship-pair-label";
import { RelationshipRevealButton } from "./relationship-reveal-button";
import { GRAPH_PERSON_TONES } from "./workspace/graph-person-tones";

export type RelationshipPanelParticipants = {
  first: RelationshipPanelParticipant;
  second: RelationshipPanelParticipant;
};

type ParticipantRow = {
  id: string;
  label: Nullable<string>;
  name: string;
  role: Nullable<string>;
};

type RelationshipPanelParticipant = Pick<CharacterGraphNodeView, "gender" | "id">;

type RelationshipPanelSummaryProps = {
  isRevealPending: boolean;
  onReveal: () => void;
  participants?: RelationshipPanelParticipants;
  relationship: SafeRelationshipEdgeView;
};

export function RelationshipPanelSummary({
  isRevealPending,
  onReveal,
  participants,
  relationship,
}: RelationshipPanelSummaryProps) {
  const t = useTranslations("relationships.details.type");
  const toPairLabel = useRelationshipPairLabel();

  if (relationship.typeHidden) {
    return (
      <SpoilerGate
        action={
          <RelationshipRevealButton isPending={isRevealPending} onReveal={onReveal}>
            {t("reveal")}
          </RelationshipRevealButton>
        }
        description={t("hiddenDescription")}
        title={t("hiddenTitle")}
        variant="compact"
      />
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
  const rows = toParticipantRows({ pair, relationship, roles: label.roles });

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 p-3">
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
      </div>

      {rows.length === 0 ? null : (
        <dl className="flex flex-col gap-2 border-t border-border pt-3">
          {rows.map((row) => (
            <div className="flex flex-col gap-0.5" key={row.id}>
              <dt className="text-xs wrap-anywhere text-muted-foreground">{row.name}</dt>
              {row.role === null ? null : (
                <dd className="text-sm font-medium wrap-anywhere text-ink">{row.role}</dd>
              )}
              {row.label === null ? null : (
                <dd className="text-sm wrap-anywhere text-foreground">{row.label}</dd>
              )}
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function toCustomLabel({
  label,
  role,
}: {
  label: Nullable<string>;
  role: Nullable<string>;
}): Nullable<string> {
  const text = label?.trim() ?? "";
  if (text === "") return null;
  if (role !== null && text.toLocaleLowerCase() === role.toLocaleLowerCase()) return null;
  return text;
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

function toParticipantRows({
  pair,
  relationship,
  roles,
}: {
  pair: RelationshipPanelParticipants;
  relationship: SafeRelationshipEdgeView;
  roles: readonly RelationshipPairRoleLabel[];
}): ParticipantRow[] {
  return [pair.first.id, pair.second.id].flatMap((id) => {
    const isSource = id === relationship.source.id;
    const role = roles.find((candidate) => candidate.participantId === id)?.label ?? null;
    const label = toCustomLabel({
      label: isSource ? relationship.sourceLabel : relationship.targetLabel,
      role,
    });
    if (role === null && label === null) return [];
    const name = isSource ? relationship.source.name : relationship.target.name;
    return [{ id, label, name, role }];
  });
}
