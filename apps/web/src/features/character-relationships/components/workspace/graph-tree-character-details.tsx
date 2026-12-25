"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { Crown, GitMerge, UserRound, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { cn } from "@/lib/utils";

import type { TreeRelative } from "../../model/workspace/graph-tree-relatives";
import type { GraphGroupedConnectionsMemory } from "./graph-grouped-connections";
import type { GraphNeighborRowView } from "./graph-neighbor-row";

import { useSpokenRelationshipRoles } from "../../model/use-relationship-role-label";
import {
  type GraphNeighborGroupMember,
  toGraphNeighborGroups,
  toGraphNeighborStats,
} from "../../model/workspace/graph-neighbor-groups";
import { GraphGroupedConnections } from "./graph-grouped-connections";
import { GRAPH_PANEL_STATS } from "./graph-panel-stats";
import { GraphPanelStatsAbout } from "./graph-panel-stats-about";
import { useGraphTreeLabels } from "./use-graph-tree-labels";

const TREE_DETAILS_STYLES = {
  sideNote: "rounded-xl border border-dashed border-border px-3 py-2 text-xs text-muted-foreground",
} as const;

const TREE_STATS = {
  cards: {
    characters: { glyph: UserRound, icon: "user-round" },
    relationships: { glyph: GitMerge, icon: "share" },
    relatives: { glyph: Users, icon: "users-round" },
  },
  example: [
    { gender: "male", type: "sibling_of" },
    { gender: "male", type: "spouse_of" },
  ],
  terms: ["relatives", "relationships", "characters"],
} as const;

type GraphTreeCharacterDetailsProps = Omit<GraphTreeCharacterHeaderProps, "anchorName"> & {
  actions?: ReactNode;
  anchorId: Nullable<string>;
  listMemory?: GraphGroupedConnectionsMemory;
  nodeOf: (id: string) => CharacterGraphNodeView | undefined;
  onOpenConnection: (connectionId: string) => void;
  relatives: readonly TreeRelative[];
  treeCharacters: number;
};

type GraphTreeCharacterHeaderProps = {
  anchorName: Nullable<string>;
  generation: Nullable<number>;
  isRoot: boolean;
  node: CharacterGraphNodeView;
  ordinal?: boolean;
  unknownGenerationLabel?: string;
};

type ShownTreeRelative = {
  other: CharacterGraphNodeView;
  relative: TreeRelative;
};

export function GraphTreeCharacterDetails({
  actions,
  anchorId,
  generation,
  isRoot,
  listMemory,
  node,
  nodeOf,
  onOpenConnection,
  ordinal = false,
  relatives,
  treeCharacters,
}: GraphTreeCharacterDetailsProps) {
  const t = useTranslations("relationships.workspace.tree.panel");
  const locale = useLocale();
  const toSpokenRoles = useSpokenRelationshipRoles();
  const labels = useGraphTreeLabels();
  const shown = relatives.flatMap((relative): ShownTreeRelative[] => {
    const other = nodeOf(relative.otherId);
    return other === undefined ? [] : [{ other, relative }];
  });
  const neighbors = {
    items: shown,
    otherIdOf: (item: ShownTreeRelative) => item.relative.otherId,
    rolesOf: (item: ShownTreeRelative) => item.relative.roles,
  };
  const groups = toGraphNeighborGroups({
    ...neighbors,
    nameOf: (id) => nodeOf(id)?.displayName ?? id,
  });
  const stats = toGraphNeighborStats(neighbors);
  const anchor = generation === null && anchorId !== null ? nodeOf(anchorId) : undefined;

  function toSideNote(anchorNode: CharacterGraphNodeView): string {
    const visibleRoles =
      relatives
        .find((relative) => relative.otherId === anchorNode.id)
        ?.roles.filter((role) => role.kind === "visible") ?? [];
    const chips = labels.roleChips({ gender: anchorNode.gender, roles: visibleRoles });
    const name = anchorNode.displayName;
    if (chips.length === 0) return t("sideNote.withoutKinship", { name });
    const spoken = toSpokenRoles(chips.map((chip) => ({ hint: null, label: chip.label })));
    const kinship = spoken.charAt(0).toLocaleLowerCase(locale) + spoken.slice(1);
    return t("sideNote.withKinship", { kinship, name });
  }

  function toRow({
    item,
    roles,
  }: GraphNeighborGroupMember<ShownTreeRelative>): GraphNeighborRowView {
    const chips = labels.roleChips({ gender: item.other.gender, roles });
    return {
      avatarUrl: item.other.displayMedia?.urls.thumb ?? null,
      chips,
      disambiguation: null,
      isSelected: false,
      label: t("openRelative", { label: toSpokenRoles(chips), name: item.other.displayName }),
      meta: null,
      name: item.other.displayName,
      onSelect: () => onOpenConnection(item.relative.connectionId),
      searchNames: [item.other.displayName, item.other.name],
    };
  }

  return (
    <>
      <GraphTreeCharacterHeader
        anchorName={null}
        generation={generation}
        isRoot={isRoot}
        node={node}
        ordinal={ordinal}
      />
      {anchor === undefined ? null : (
        <p className={TREE_DETAILS_STYLES.sideNote}>{toSideNote(anchor)}</p>
      )}
      <section aria-label={t("stats.label")} className={GRAPH_PANEL_STATS.section}>
        <ul className={GRAPH_PANEL_STATS.list.trio}>
          <li>
            <StatCard
              {...GRAPH_PANEL_STATS.cardWithAbout}
              icon={TREE_STATS.cards.relatives.icon}
              iconSlot={<TREE_STATS.cards.relatives.glyph aria-hidden />}
              label={<span className={GRAPH_PANEL_STATS.label}>{t("stats.relatives")}</span>}
              value={stats.characterCount}
            />
          </li>
          <li className={GRAPH_PANEL_STATS.aboutItem}>
            <StatCard
              {...GRAPH_PANEL_STATS.cardWithAbout}
              icon={TREE_STATS.cards.relationships.icon}
              iconSlot={<TREE_STATS.cards.relationships.glyph aria-hidden />}
              label={<span className={GRAPH_PANEL_STATS.label}>{t("stats.relationships")}</span>}
              value={stats.relationshipCount}
            />
            <GraphPanelStatsAbout
              definitions={TREE_STATS.terms.map((term) => ({
                icon: TREE_STATS.cards[term].glyph,
                term: t(`stats.${term}`),
                text: t(`stats.explain.${term}`),
              }))}
              example={{
                relationships: TREE_STATS.example,
                text: t("stats.explain.example"),
              }}
            />
          </li>
          <li>
            <StatCard
              {...GRAPH_PANEL_STATS.cardWithAbout}
              icon={TREE_STATS.cards.characters.icon}
              iconSlot={<TREE_STATS.cards.characters.glyph aria-hidden />}
              label={<span className={GRAPH_PANEL_STATS.label}>{t("stats.characters")}</span>}
              value={treeCharacters}
            />
          </li>
        </ul>
      </section>
      {actions}
      <GraphGroupedConnections
        {...listMemory}
        characterCount={null}
        emptyReason="unavailable"
        groups={groups}
        rowOf={toRow}
        scope="family"
      />
    </>
  );
}

export function GraphTreeCharacterHeader({
  anchorName,
  generation,
  isRoot,
  node,
  ordinal = false,
  unknownGenerationLabel,
}: GraphTreeCharacterHeaderProps) {
  const t = useTranslations("relationships.workspace.tree.panel");
  const labels = useGraphTreeLabels();

  return (
    <>
      <div className="flex items-center gap-3">
        <Avatar
          className={cn(
            "size-14 shrink-0 border-2 border-card",
            isRoot ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : "ring-1 ring-border",
          )}
        >
          {node.displayMedia === null ? null : (
            <AvatarImage alt="" className="object-cover" src={node.displayMedia.urls.card} />
          )}
          <AvatarFallback className="font-heading text-2xl">
            {node.displayName.trim().charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-col gap-1.5">
          <h3 className="flex min-w-0 font-sans">
            <TruncatedText
              className="font-heading text-xl leading-tight font-semibold break-words text-ink"
              lines={2}
              text={node.displayName}
            />
          </h3>
          <div className="flex flex-wrap gap-1">
            {isRoot ? (
              <Badge variant="primary">
                <Crown aria-hidden className="size-3" />
                {t("root")}
              </Badge>
            ) : null}
            <Badge variant="outline">
              {toGenerationText({
                generation,
                labels,
                ordinal,
                unconfirmed: unknownGenerationLabel ?? t("generationUnconfirmed"),
              })}
            </Badge>
            {node.isFavorite ? (
              <Badge variant="outline">
                <UiIcon className="text-favorite" name="heart-fill" size={12} />
                {t("favorite")}
              </Badge>
            ) : null}
          </div>
        </div>
      </div>
      {generation === null && anchorName !== null ? (
        <p className={TREE_DETAILS_STYLES.sideNote}>{t("sideHint", { name: anchorName })}</p>
      ) : null}
    </>
  );
}

function toGenerationText({
  generation,
  labels,
  ordinal,
  unconfirmed,
}: {
  generation: Nullable<number>;
  labels: ReturnType<typeof useGraphTreeLabels>;
  ordinal: boolean;
  unconfirmed: string;
}): string {
  if (generation === null) return unconfirmed;
  return ordinal ? labels.ordinalGeneration(generation) : labels.generation(generation);
}
