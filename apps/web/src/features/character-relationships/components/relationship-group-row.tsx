"use client";

import type { CharacterRelationshipListItemView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import type { RelationshipActions, RelationshipBookDetails } from "../model/relationship-adapter";

import { hasRelationshipActions } from "../model/relationship-adapter";
import { hasRelationshipItemHiddenValues } from "../model/relationship-reveal";
import { useRelationshipCounterpartRole } from "../model/use-relationship-counterpart-role";
import { useRelationshipLabels } from "../model/use-relationship-labels";
import { RelationshipActionsMenu } from "./relationship-actions-menu";
import { RelationshipDescriptionExcerpt } from "./relationship-description-excerpt";
import { GRAPH_PERSON_TONES } from "./workspace/graph-person-tones";

const RELATIONSHIP_GROUP_ROW = {
  detailSeparator: " · ",
} as const;

type RelationshipGroupRowProps = {
  actions: RelationshipActions;
  counterpartName: string;
  focusCharacterId: string;
  item: CharacterRelationshipListItemView;
  onOpen: (relationshipId: string) => void;
  ownBookDetails?: Nullable<RelationshipBookDetails>;
  showsActiveStatus: boolean;
};

export function RelationshipGroupRow({
  actions,
  counterpartName,
  focusCharacterId,
  item,
  onOpen,
  ownBookDetails = null,
  showsActiveStatus,
}: RelationshipGroupRowProps) {
  const t = useTranslations("relationships.card");
  const tGroups = useTranslations("relationships.groups");
  const labels = useRelationshipLabels();
  const toCounterpartRole = useRelationshipCounterpartRole();
  const { effectiveState, relationship } = item;
  const role = toCounterpartRole({ focusCharacterId, relationship });
  const tone = GRAPH_PERSON_TONES[role === null ? "masked" : (relationship.category ?? "masked")];
  const ToneIcon = tone.icon;
  const status = effectiveState?.status ?? null;
  const details = [
    relationship.typeHidden || relationship.category === null
      ? null
      : labels.category(relationship.category),
    relationship.isCanonical === true ? t("canonical") : null,
    status === null || (status === "active" && !showsActiveStatus) ? null : labels.status(status),
  ].flatMap((detail) => (detail === null ? [] : [detail]));

  return (
    <li
      className="relative flex min-w-0 items-start gap-2.5 rounded-lg px-2 py-1.5 transition-colors touch-top-0.75 hover:bg-muted"
      data-relationship-id={relationship.id}
    >
      <span
        aria-hidden
        className={cn("grid size-8 shrink-0 place-items-center rounded-lg border", tone.chip)}
      >
        <ToneIcon className={cn("size-4", tone.iconColor)} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <button
          className="flex min-w-0 cursor-pointer flex-col gap-0.5 text-left outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
          onClick={() => onOpen(relationship.id)}
          type="button"
        >
          <span className="sr-only">{counterpartName}, </span>
          <span
            className={cn(
              "text-sm font-medium wrap-anywhere",
              role === null ? "text-muted-foreground" : "text-foreground",
            )}
          >
            {role ?? t("typeHidden")}
          </span>{" "}
          {details.length === 0 ? null : (
            <span className="text-xs wrap-anywhere text-muted-foreground">
              {details.join(RELATIONSHIP_GROUP_ROW.detailSeparator)}
            </span>
          )}
        </button>
        {effectiveState === null ? null : <RelationshipDescriptionExcerpt state={effectiveState} />}
      </div>
      {hasRelationshipActions(actions) ? (
        <RelationshipActionsMenu
          actions={actions}
          hasHiddenValues={hasRelationshipItemHiddenValues(item)}
          label={tGroups("rowMenu", { name: counterpartName, role: role ?? t("typeHidden") })}
          ownBookDetails={ownBookDetails}
          participantNames={{ source: relationship.source.name, target: relationship.target.name }}
          relationshipId={relationship.id}
        />
      ) : null}
    </li>
  );
}
