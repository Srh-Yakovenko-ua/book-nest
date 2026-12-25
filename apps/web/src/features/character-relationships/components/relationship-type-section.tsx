"use client";

import type { Nullable, SafeRelationshipEdgeView } from "@app/shared";

import { useTranslations } from "next-intl";

import { SpoilerGate } from "@/components/spoiler-gate";
import { Badge } from "@/components/ui/badge";

import {
  orderRelationshipParticipants,
  toRelationshipRoleEdge,
} from "../model/relationship-pair-presentation";
import { toRelationshipRevealControl } from "../model/relationship-reveal";
import { useRelationshipLabels } from "../model/use-relationship-labels";
import { useRelationshipSideRoles } from "../model/use-relationship-pair-sides";
import { RelationshipRevealButton } from "./relationship-reveal-button";
import { RelationshipSideRoleText } from "./relationship-side-role-text";

type RelationshipTypeSectionProps = {
  focusCharacterId: Nullable<string>;
  isRevealPending: boolean;
  onHide?: () => void;
  onReveal: () => void;
  relationship: SafeRelationshipEdgeView;
};

export function RelationshipTypeSection({
  focusCharacterId,
  isRevealPending,
  onHide,
  onReveal,
  relationship,
}: RelationshipTypeSectionProps) {
  const t = useTranslations("relationships");
  const labels = useRelationshipLabels();
  const toSideRoles = useRelationshipSideRoles();

  if (relationship.typeHidden) {
    return (
      <SpoilerGate
        action={
          <RelationshipRevealButton
            action="show"
            control={toRelationshipRevealControl({ action: "show" })}
            isPending={isRevealPending}
            onClick={onReveal}
          >
            {t("details.type.reveal")}
          </RelationshipRevealButton>
        }
        description={t("details.type.hiddenDescription")}
        title={t("details.type.hiddenTitle")}
        variant="compact"
      />
    );
  }

  const typeLabel = labels.edgeType(relationship);
  const [first, second] = orderRelationshipParticipants({
    focusCharacterId,
    source: relationship.source,
    target: relationship.target,
  });
  const sides = toSideRoles({ edge: toRelationshipRoleEdge(relationship), first, second });
  const roles = sides.flatMap((side) => {
    if (side.role === null && side.note === null) return [];
    const name = side.participantId === first.id ? first.name : second.name;
    return [{ name, note: side.note, participantId: side.participantId, role: side.role }];
  });

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-sans text-base font-semibold text-ink">{t("details.type.heading")}</h3>
        {onHide === undefined ? null : (
          <RelationshipRevealButton
            action="hide"
            control={toRelationshipRevealControl({ action: "hide" })}
            onClick={onHide}
          >
            {t("details.type.hide")}
          </RelationshipRevealButton>
        )}
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {relationship.category === null ? null : (
          <li>
            <Badge variant="primary">{labels.category(relationship.category)}</Badge>
          </li>
        )}
        {typeLabel === null ? null : (
          <li className="max-w-full">
            <Badge className="max-w-full" variant="outline">
              <span className="truncate">{typeLabel}</span>
            </Badge>
          </li>
        )}
        <li>
          <Badge variant="secondary">{labels.directionality(relationship.directionality)}</Badge>
        </li>
        {relationship.isCanonical === true ? (
          <li>
            <Badge variant="info">{t("card.canonical")}</Badge>
          </li>
        ) : null}
      </ul>
      {roles.length === 0 ? null : (
        <div className="flex flex-col gap-1">
          <h4 className="font-sans text-xs font-semibold text-muted-foreground">
            {t("details.labels")}
          </h4>
          <ul className="flex flex-col gap-1.5 text-sm text-foreground">
            {roles.map(({ name, note, participantId, role }) => (
              <li className="flex min-w-0 flex-col gap-0.5" key={participantId}>
                {role === null ? null : <RelationshipSideRoleText name={name} role={role} />}
                {note === null ? null : (
                  <span className="text-xs wrap-anywhere text-muted-foreground">
                    {t("card.participantLabel", { label: note, name })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
