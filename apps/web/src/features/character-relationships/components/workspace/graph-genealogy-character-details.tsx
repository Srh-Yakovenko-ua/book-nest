"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { ChevronsDownUp, ChevronsUpDown, GitFork } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import type { GenealogyRelativeGroup } from "../../model/workspace/graph-genealogy-relatives";
import type {
  GraphNeighborGroup,
  GraphNeighborGroupMember,
} from "../../model/workspace/graph-neighbor-groups";
import type { GraphGroupedConnectionsMemory } from "./graph-grouped-connections";
import type { GraphNeighborRowView } from "./graph-neighbor-row";

import { useSpokenRelationshipRoles } from "../../model/use-relationship-role-label";
import { countGraphNeighborMembers } from "../../model/workspace/graph-neighbor-group-state";
import { GraphGroupedConnections } from "./graph-grouped-connections";
import { GraphTreeCharacterHeader } from "./graph-tree-character-details";
import { useGraphTreeLabels } from "./use-graph-tree-labels";

export type GraphGenealogyCollapse = {
  hidden: number;
  isCollapsed: boolean;
  onToggle: () => void;
};

type GraphGenealogyCharacterDetailsProps = {
  actions?: ReactNode;
  anchorName: Nullable<string>;
  collapse: Nullable<GraphGenealogyCollapse>;
  generation: Nullable<number>;
  groups: readonly GenealogyRelativeGroup[];
  isHidden: (characterId: string) => boolean;
  listMemory?: GraphGroupedConnectionsMemory;
  node: CharacterGraphNodeView;
  nodeOf: (characterId: string) => CharacterGraphNodeView | undefined;
  onGoToRelative: (characterId: string) => void;
};

export function GraphGenealogyCharacterDetails({
  actions,
  anchorName,
  collapse,
  generation,
  groups,
  isHidden,
  listMemory,
  node,
  nodeOf,
  onGoToRelative,
}: GraphGenealogyCharacterDetailsProps) {
  const t = useTranslations("relationships.workspace.genealogy");
  const labels = useGraphTreeLabels();
  const toSpokenRoles = useSpokenRelationshipRoles();
  const shownGroups = groups.flatMap((group): GraphNeighborGroup<CharacterGraphNodeView>[] => {
    const members = group.members.flatMap((member) => {
      const other = nodeOf(member.otherId);
      return other === undefined ? [] : [{ ...member, item: other }];
    });
    return members.length === 0 ? [] : [{ id: group.id, members }];
  });

  function toRow({
    item: other,
    roles,
  }: GraphNeighborGroupMember<CharacterGraphNodeView>): GraphNeighborRowView {
    const chips = labels.roleChips({ gender: other.gender, roles });
    return {
      avatarUrl: other.displayMedia?.urls.thumb ?? null,
      chips,
      disambiguation: null,
      isSelected: false,
      label: t("panel.openRelative", { name: other.displayName, role: toSpokenRoles(chips) }),
      meta: isHidden(other.id) ? { icon: GitFork, text: t("search.collapsed") } : null,
      name: other.displayName,
      onSelect: () => onGoToRelative(other.id),
      searchNames: [other.displayName, other.name],
    };
  }

  return (
    <>
      <GraphTreeCharacterHeader
        anchorName={anchorName}
        generation={generation}
        isRoot={false}
        node={node}
        ordinal
        unknownGenerationLabel={t("panel.generationUnknown")}
      />
      {collapse === null ? null : <CollapseButton collapse={collapse} />}
      {actions}
      <GraphGroupedConnections
        {...listMemory}
        characterCount={countGraphNeighborMembers(shownGroups)}
        emptyReason="unavailable"
        groups={shownGroups}
        rowOf={toRow}
        scope="family"
      />
    </>
  );
}

function CollapseButton({ collapse }: { collapse: GraphGenealogyCollapse }) {
  const t = useTranslations("relationships.workspace.genealogy.panel");

  return (
    <Button
      className="w-full group-data-compact/panel:h-11"
      onClick={collapse.onToggle}
      size="sm"
      type="button"
      variant="outline"
    >
      {collapse.isCollapsed ? <ChevronsUpDown aria-hidden /> : <ChevronsDownUp aria-hidden />}
      {collapse.isCollapsed ? t("expand", { count: collapse.hidden }) : t("collapse")}
    </Button>
  );
}
