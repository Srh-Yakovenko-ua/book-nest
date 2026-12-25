"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { BOOK_CHARACTER_UNSPECIFIED } from "@app/shared";
import { GitFork, Orbit, Route, UserRound, Users } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { useGraphNeighborLabel } from "./use-graph-neighbor-label";

export type GraphNetworkCharacterConnection = {
  connectionId: string;
  other: CharacterGraphNodeView;
  otherGroupLabel: Nullable<string>;
  roles: readonly GraphNeighborRole[];
  semantics: GraphPairSemantics;
};

type GraphNetworkCharacterDetailsProps = {
  bookId: string;
  connections: readonly GraphNetworkCharacterConnection[];
  groupLabel: Nullable<string>;
  isPartial: boolean;
  listMemory?: GraphGroupedConnectionsMemory;
  node: CharacterGraphNodeView;
  onExploreAround: () => void;
  onFindPath: () => void;
  onOpenConnection: (connectionId: string) => void;
  onOpenTree: () => void;
};

export function GraphNetworkCharacterDetails({
  bookId,
  connections,
  groupLabel,
  isPartial,
  listMemory,
  node,
  onExploreAround,
  onFindPath,
  onOpenConnection,
  onOpenTree,
}: GraphNetworkCharacterDetailsProps) {
  const t = useTranslations("relationships.workspace.networkPanel.character");
  const tPanel = useTranslations("relationships.workspace.panel");
  const tScope = useTranslations("relationships.workspace.network.stats.scope");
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
  const relatedCount = new Set(connections.map((connection) => connection.other.id)).size;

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
      meta: null,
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
          <h3 className="flex min-w-0 font-sans">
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
          <p className="text-sm text-muted-foreground tabular-nums">
            {t("related", { count: relatedCount })}
          </p>
          {isPartial ? <p className="text-xs text-muted-foreground">{tScope("partial")}</p> : null}
          <Button
            asChild
            className="relative h-auto self-start px-0 after:absolute after:inset-x-0 after:-inset-y-1 group-data-compact/panel:after:-inset-y-3.5"
            size="xs"
            variant="link"
          >
            <Link href={getCharacterDetailsPath({ bookId, characterId: node.id, tab: "books" })}>
              <UserRound aria-hidden />
              {t("actions.profile")}
            </Link>
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Button
          className="w-full group-data-compact/panel:h-11"
          onClick={onExploreAround}
          size="card"
          type="button"
        >
          <Orbit aria-hidden />
          {t("actions.around")}
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button
            className="min-w-0 grow group-data-compact/panel:h-11"
            onClick={onOpenTree}
            size="card"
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
            size="card"
            type="button"
            variant="outline"
          >
            <Route aria-hidden />
            {t("actions.path")}
          </Button>
        </div>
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
