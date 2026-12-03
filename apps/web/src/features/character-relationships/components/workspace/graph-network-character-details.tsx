"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { BOOK_CHARACTER_UNSPECIFIED } from "@app/shared";
import {
  Crosshair,
  GitFork,
  MapPinned,
  MapPinOff,
  Orbit,
  Route,
  UserRound,
  Users,
  Waypoints,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { getCharacterDetailsPath } from "@/features/characters";
import { Link } from "@/i18n/navigation";

import type { GraphNeighborRole } from "../../model/workspace/graph-neighbor-role";
import type { GraphPairSemantics } from "../../model/workspace/graph-person-semantics";
import type { GraphGroupedConnectionsMemory } from "./graph-grouped-connections";
import type { GraphNeighborRowView } from "./graph-neighbor-row";

import {
  type GraphNeighborGroupMember,
  toGraphNeighborGroups,
} from "../../model/workspace/graph-neighbor-groups";
import { GraphGroupedConnections } from "./graph-grouped-connections";
import { GRAPH_PANEL_STATS } from "./graph-panel-stats";
import { GraphPanelStatsAbout } from "./graph-panel-stats-about";
import { useGraphNeighborLabel } from "./use-graph-neighbor-label";

const NETWORK_STATS = {
  cards: {
    pairsAvailable: { glyph: Users, icon: "users-round" },
    pairsOnMap: { glyph: MapPinned, icon: "map-pin" },
    relationsAvailable: { glyph: Waypoints, icon: "link" },
  },
  example: [{ gender: "male", type: "sibling_of" }, { type: "enemy_of" }],
  terms: ["pairsOnMap", "pairsAvailable", "relationsAvailable"],
} as const;

export type GraphNetworkCharacterConnection = {
  connectionId: string;
  isOnMap: boolean;
  other: CharacterGraphNodeView;
  otherGroupLabel: Nullable<string>;
  roles: readonly GraphNeighborRole[];
  semantics: GraphPairSemantics;
};

export type GraphNetworkCharacterCounts = {
  pairsAvailable: number;
  pairsOnMap: number;
  relationsAvailable: number;
};

type GraphNetworkCharacterDetailsProps = {
  bookId: string;
  connections: readonly GraphNetworkCharacterConnection[];
  counts: GraphNetworkCharacterCounts;
  groupLabel: Nullable<string>;
  listMemory?: GraphGroupedConnectionsMemory;
  node: CharacterGraphNodeView;
  onExploreAround: () => void;
  onFindPath: () => void;
  onFocusOnMap: Nullable<() => void>;
  onOpenConnection: (connectionId: string) => void;
  onOpenTree: () => void;
};

export function GraphNetworkCharacterDetails({
  bookId,
  connections,
  counts,
  groupLabel,
  listMemory,
  node,
  onExploreAround,
  onFindPath,
  onFocusOnMap,
  onOpenConnection,
  onOpenTree,
}: GraphNetworkCharacterDetailsProps) {
  const t = useTranslations("relationships.workspace.networkPanel.character");
  const tPanel = useTranslations("relationships.workspace.panel");
  const tImportance = useTranslations("characters.importance");
  const toNeighborLabel = useGraphNeighborLabel();
  const nameById = new Map(
    connections.map((item) => [item.other.id, item.other.displayName] as const),
  );
  const groups = toGraphNeighborGroups({
    items: connections,
    nameOf: (id) => nameById.get(id) ?? id,
    otherIdOf: (item) => item.other.id,
    rolesOf: (item) => item.roles,
  });
  const importance =
    node.importance === BOOK_CHARACTER_UNSPECIFIED.importance ? null : node.importance;
  const hasBadges = groupLabel !== null || importance !== null || node.isFavorite;

  function toRow({
    item,
    roles,
  }: GraphNeighborGroupMember<GraphNetworkCharacterConnection>): GraphNeighborRowView {
    const neighborLabel = toNeighborLabel({ other: item.other, roles, semantics: item.semantics });
    return {
      avatarUrl: item.other.displayMedia?.urls.thumb ?? null,
      chips: neighborLabel.chips,
      disambiguation: item.otherGroupLabel,
      isSelected: false,
      label: t("pairs.open", {
        label: neighborLabel.spokenLabel,
        name:
          item.otherGroupLabel === null
            ? item.other.displayName
            : t("pairs.nameInGroup", { group: item.otherGroupLabel, name: item.other.displayName }),
      }),
      meta: item.isOnMap ? null : { icon: MapPinOff, text: t("pairs.offMap") },
      name: item.other.displayName,
      onSelect: () => onOpenConnection(item.connectionId),
      searchNames: [item.other.displayName, item.other.name],
    };
  }

  return (
    <>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar className="size-14 shrink-0 border-2 border-card ring-1 ring-border">
          {node.displayMedia === null ? null : (
            <AvatarImage alt="" className="object-cover" src={node.displayMedia.urls.card} />
          )}
          <AvatarFallback className="font-heading text-2xl">
            {node.displayName.trim().charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h3 className="flex min-w-0">
            <TruncatedText
              className="font-heading text-xl leading-tight font-semibold break-words text-ink"
              lines={2}
              text={node.displayName}
            />
          </h3>
          {hasBadges ? (
            <div className="flex min-w-0 flex-wrap gap-1">
              {groupLabel === null ? null : (
                <Badge className="max-w-full" variant="primary">
                  <Users aria-hidden className="size-3" />
                  <span aria-hidden className="flex min-w-0">
                    <TruncatedText text={groupLabel} />
                  </span>
                  <span className="sr-only">{t("group", { name: groupLabel })}</span>
                </Badge>
              )}
              {importance === null ? null : (
                <Badge variant="outline">
                  {tPanel("person.importance", { label: tImportance(importance) })}
                </Badge>
              )}
              {node.isFavorite ? (
                <Badge variant="outline">
                  <UiIcon className="text-favorite" name="heart-fill" size={12} />
                  {tPanel("character.favorite")}
                </Badge>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <section aria-label={t("stats.label")} className={GRAPH_PANEL_STATS.section}>
        <ul className={GRAPH_PANEL_STATS.list.trio}>
          <li>
            <StatCard
              {...GRAPH_PANEL_STATS.cardWithAbout}
              icon={NETWORK_STATS.cards.pairsOnMap.icon}
              iconSlot={<NETWORK_STATS.cards.pairsOnMap.glyph aria-hidden />}
              label={<span className={GRAPH_PANEL_STATS.label}>{t("stats.pairsOnMap")}</span>}
              value={counts.pairsOnMap}
            />
          </li>
          <li>
            <StatCard
              {...GRAPH_PANEL_STATS.cardWithAbout}
              icon={NETWORK_STATS.cards.pairsAvailable.icon}
              iconSlot={<NETWORK_STATS.cards.pairsAvailable.glyph aria-hidden />}
              label={<span className={GRAPH_PANEL_STATS.label}>{t("stats.pairsAvailable")}</span>}
              value={counts.pairsAvailable}
            />
          </li>
          <li className={GRAPH_PANEL_STATS.aboutItem}>
            <StatCard
              {...GRAPH_PANEL_STATS.cardWithAbout}
              icon={NETWORK_STATS.cards.relationsAvailable.icon}
              iconSlot={<NETWORK_STATS.cards.relationsAvailable.glyph aria-hidden />}
              label={
                <span className={GRAPH_PANEL_STATS.label}>{t("stats.relationsAvailable")}</span>
              }
              value={counts.relationsAvailable}
            />
            <GraphPanelStatsAbout
              definitions={NETWORK_STATS.terms.map((term) => ({
                icon: NETWORK_STATS.cards[term].glyph,
                term: t(`stats.${term}`),
                text: t(`stats.explain.${term}`),
              }))}
              example={{
                relationships: NETWORK_STATS.example,
                text: t("stats.explain.example"),
              }}
            />
          </li>
        </ul>
      </section>
      <div className="flex flex-wrap gap-2">
        {onFocusOnMap === null ? null : (
          <Button
            className="w-full group-data-compact/panel:h-11"
            onClick={onFocusOnMap}
            type="button"
          >
            <Crosshair aria-hidden />
            {t("actions.focus")}
          </Button>
        )}
        <Button
          className="min-w-0 grow group-data-compact/panel:h-11"
          onClick={onExploreAround}
          type="button"
          variant={onFocusOnMap === null ? "default" : "outline"}
        >
          <Orbit aria-hidden />
          {t("actions.around")}
        </Button>
        <Button
          className="min-w-0 grow group-data-compact/panel:h-11"
          onClick={onOpenTree}
          type="button"
          variant="outline"
        >
          <GitFork aria-hidden />
          {t("actions.tree")}
        </Button>
        <Button
          className="min-w-0 grow group-data-compact/panel:h-11"
          data-graph-path-origin="details"
          onClick={onFindPath}
          type="button"
          variant="outline"
        >
          <Route aria-hidden />
          {t("actions.path")}
        </Button>
        <Button asChild className="min-w-0 grow group-data-compact/panel:h-11" variant="outline">
          <Link href={getCharacterDetailsPath({ bookId, characterId: node.id })}>
            <UserRound aria-hidden />
            {t("actions.profile")}
          </Link>
        </Button>
      </div>
      <GraphGroupedConnections
        {...listMemory}
        characterCount={null}
        emptyReason="unavailable"
        groups={groups}
        rowOf={toRow}
        scope="direct"
      />
    </>
  );
}
