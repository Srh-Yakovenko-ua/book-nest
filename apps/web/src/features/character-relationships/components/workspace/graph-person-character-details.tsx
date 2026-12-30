"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { Crown, GitFork, Route, UserRound, Users, Waypoints } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useState } from "react";

import { UiIcon } from "@/components/icons";
import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { getCharacterDetailsPath } from "@/features/characters";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import type { GraphNeighborRole } from "../../model/workspace/graph-neighbor-role";
import type { GraphPairSemantics } from "../../model/workspace/graph-person-semantics";
import type {
  GraphGroupedConnectionsEmpty,
  GraphGroupedConnectionsMemory,
} from "./graph-grouped-connections";
import type { GraphNeighborRowView } from "./graph-neighbor-row";

import {
  type GraphNeighborGroupMember,
  toGraphNeighborGroups,
  toGraphNeighborStats,
} from "../../model/workspace/graph-neighbor-groups";
import { GraphGroupedConnections } from "./graph-grouped-connections";
import { GRAPH_PANEL_STATS } from "./graph-panel-stats";
import { GraphPanelStatsAbout } from "./graph-panel-stats-about";
import { useGraphNeighborLabel } from "./use-graph-neighbor-label";
import { useIsScrolledPastPanelTop } from "./use-is-scrolled-past-panel-top";

const PERSON_IDENTITY = {
  anchor: "sticky -top-4 z-10 -mx-4 -mb-3.5 h-0",
  bar: "absolute inset-x-0 top-0 flex items-center gap-2 border-b border-border bg-card px-4 py-2 transition-opacity motion-reduce:transition-none",
  barHeight: 40,
  hidden: "invisible opacity-0",
  shown: "visible opacity-100",
} as const;

const PERSON_STATS = {
  cards: {
    connected: { glyph: Users, icon: "users-round" },
    relationships: { glyph: Waypoints, icon: "link" },
  },
  example: [{ gender: "male", type: "sibling_of" }, { type: "enemy_of" }],
} as const;

export type GraphPersonNearestItem = {
  connectionId: string;
  other: CharacterGraphNodeView;
  roles: readonly GraphNeighborRole[];
  semantics: GraphPairSemantics;
};

type GraphPersonBranchAction = { count: number; expanded: boolean; onToggle: () => void };

type GraphPersonCharacterDetailsProps = {
  bookId: string;
  branch: Nullable<GraphPersonBranchAction>;
  children?: ReactNode;
  emptyReason: GraphGroupedConnectionsEmpty;
  hop: Nullable<number>;
  isPartial: boolean;
  isRoot: boolean;
  listMemory?: GraphGroupedConnectionsMemory;
  nearest: readonly GraphPersonNearestItem[];
  node: CharacterGraphNodeView;
  onFindPath: Nullable<() => void>;
  onHoverConnection?: (connectionId: Nullable<string>) => void;
  onMakeCenter: Nullable<() => void>;
  onOpenConnection: (connectionId: string) => void;
};

export function GraphPersonCharacterDetails({
  bookId,
  branch,
  children,
  emptyReason,
  hop,
  isPartial,
  isRoot,
  listMemory,
  nearest,
  node,
  onFindPath,
  onHoverConnection,
  onMakeCenter,
  onOpenConnection,
}: GraphPersonCharacterDetailsProps) {
  const t = useTranslations("relationships.workspace.panel.character");
  const tPerson = useTranslations("relationships.workspace.panel.person");
  const tImportance = useTranslations("characters.importance");
  const tCommon = useTranslations("common");
  const collapsedId = useId();
  const [identity, setIdentity] = useState<Nullable<HTMLElement>>(null);
  const isIdentityScrolledAway = useIsScrolledPastPanelTop({
    element: identity,
    offset: PERSON_IDENTITY.barHeight,
  });
  const toNeighborLabel = useGraphNeighborLabel();
  const nameById = new Map(nearest.map((item) => [item.other.id, item.other.displayName] as const));
  const neighbors = {
    items: nearest,
    otherIdOf: (item: GraphPersonNearestItem) => item.other.id,
    rolesOf: (item: GraphPersonNearestItem) => item.roles,
  };
  const groups = toGraphNeighborGroups({ ...neighbors, nameOf: (id) => nameById.get(id) ?? id });
  const stats = toGraphNeighborStats(neighbors);
  const importance = node.importance === "not_specified" ? null : node.importance;
  const hasBadges = isRoot || importance !== null || node.isFavorite;

  function toRow({
    item,
    roles,
  }: GraphNeighborGroupMember<GraphPersonNearestItem>): GraphNeighborRowView {
    const neighborLabel = toNeighborLabel({ other: item.other, roles, semantics: item.semantics });
    return {
      avatarUrl: item.other.displayMedia?.urls.thumb ?? null,
      chips: neighborLabel.chips,
      disambiguation: null,
      isSelected: false,
      label: tPerson("openPair", {
        label: neighborLabel.spokenLabel,
        name: item.other.displayName,
      }),
      meta: null,
      name: item.other.displayName,
      onHoverChange:
        onHoverConnection === undefined
          ? undefined
          : (isActive) => onHoverConnection(isActive ? item.connectionId : null),
      onSelect: () => onOpenConnection(item.connectionId),
      searchNames: [item.other.displayName, item.other.name],
    };
  }

  return (
    <>
      <div aria-hidden className={PERSON_IDENTITY.anchor}>
        <div
          className={cn(
            PERSON_IDENTITY.bar,
            isIdentityScrolledAway ? PERSON_IDENTITY.shown : PERSON_IDENTITY.hidden,
          )}
          data-graph-person-identity-bar
        >
          <Avatar size="sm">
            {node.displayMedia === null ? null : (
              <AvatarImage alt="" src={node.displayMedia.urls.thumb} />
            )}
            <AvatarFallback>{node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="line-clamp-2 min-w-0 font-heading text-base font-semibold wrap-anywhere text-ink sm:text-lg">
            {node.displayName}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-3" ref={setIdentity}>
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
          {isRoot || hop === null ? null : (
            <p className="text-sm text-muted-foreground">
              {tPerson(hop === 1 ? "centerLink.direct" : "centerLink.indirect")}
            </p>
          )}
          {hasBadges ? (
            <div className="flex flex-wrap gap-1">
              {isRoot ? (
                <Badge variant="primary">
                  <Crown aria-hidden className="size-3" />
                  {tPerson("root")}
                </Badge>
              ) : null}
              {importance === null ? null : (
                <Badge variant="outline">
                  {tPerson("importance", { label: tImportance(importance) })}
                </Badge>
              )}
              {node.isFavorite ? (
                <Badge variant="outline">
                  <UiIcon className="text-favorite" name="heart-fill" size={12} />
                  {t("favorite")}
                </Badge>
              ) : null}
            </div>
          ) : null}
          <Button
            asChild
            className="relative h-auto self-start px-0 after:absolute after:inset-x-0 after:-inset-y-1 group-data-compact/panel:after:-inset-y-3.5"
            size="xs"
            variant="link"
          >
            <Link
              href={getCharacterDetailsPath({ bookId, characterId: node.id, tab: "books" })}
              rel="noopener noreferrer"
              target="_blank"
            >
              <UserRound aria-hidden />
              {tPerson("viewProfile")}
              <span className="sr-only">{tCommon("opensInNewTab")}</span>
            </Link>
          </Button>
        </div>
      </div>
      <section aria-label={tPerson("stats.label")} className={GRAPH_PANEL_STATS.section}>
        <ul className={GRAPH_PANEL_STATS.list.pair}>
          <li>
            <StatCard
              {...GRAPH_PANEL_STATS.cardWithAbout}
              icon={PERSON_STATS.cards.connected.icon}
              iconSlot={<PERSON_STATS.cards.connected.glyph aria-hidden />}
              label={<span className={GRAPH_PANEL_STATS.label}>{tPerson("stats.connected")}</span>}
              value={stats.characterCount}
            />
          </li>
          <li className={GRAPH_PANEL_STATS.aboutItem}>
            <StatCard
              {...GRAPH_PANEL_STATS.cardWithAbout}
              icon={PERSON_STATS.cards.relationships.icon}
              iconSlot={<PERSON_STATS.cards.relationships.glyph aria-hidden />}
              label={
                <span className={GRAPH_PANEL_STATS.label}>{tPerson("stats.relationships")}</span>
              }
              value={stats.relationshipCount}
            />
            <GraphPanelStatsAbout
              definitions={[
                {
                  icon: PERSON_STATS.cards.connected.glyph,
                  term: tPerson("stats.connected"),
                  text: tPerson("stats.explain.connected"),
                },
                {
                  icon: PERSON_STATS.cards.relationships.glyph,
                  term: tPerson("stats.relationships"),
                  text: tPerson("stats.explain.relationships"),
                },
              ]}
              example={{
                relationships: PERSON_STATS.example,
                text: tPerson("stats.explain.example"),
              }}
              partial={isPartial ? tPerson("stats.partial") : undefined}
            />
          </li>
        </ul>
      </section>
      {branch === null || branch.expanded ? null : (
        <section
          aria-labelledby={collapsedId}
          className="flex gap-2.5 rounded-xl border border-border bg-muted/40 p-3"
        >
          <GitFork aria-hidden className="mt-0.5 size-4 shrink-0 text-icon" />
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <h4 className="font-sans font-semibold text-ink" id={collapsedId}>
              {t("collapsedTitle")}
            </h4>
            {branch.count === 0 ? null : (
              <p className="text-foreground">{t("collapsedHidden", { count: branch.count })}</p>
            )}
            <p className="text-muted-foreground">{t("branchNote")}</p>
          </div>
        </section>
      )}
      {onMakeCenter === null && onFindPath === null && branch === null ? null : (
        <div className="flex flex-col gap-2">
          {onMakeCenter === null ? null : (
            <Button
              className="w-full group-data-compact/panel:h-11"
              onClick={onMakeCenter}
              size="card"
              type="button"
            >
              <Crown aria-hidden />
              {tPerson("makeCenter")}
            </Button>
          )}
          {onFindPath === null ? null : (
            <Button
              className="w-full group-data-compact/panel:h-11"
              data-graph-path-origin="details"
              onClick={onFindPath}
              size="card"
              type="button"
              variant="outline"
            >
              <Route aria-hidden />
              {tPerson("pathTo")}
            </Button>
          )}
          {branch === null ? null : (
            <Button
              className="w-full group-data-compact/panel:h-11"
              onClick={branch.onToggle}
              size="card"
              type="button"
              variant={branch.expanded ? "ghost" : "secondary"}
            >
              <UiIcon name={branch.expanded ? "minus" : "plus"} size={14} />
              {t(branch.expanded ? "collapse" : "expand")}
            </Button>
          )}
        </div>
      )}
      {children}
      <GraphGroupedConnections
        {...listMemory}
        characterCount={null}
        emptyReason={emptyReason}
        groups={groups}
        rowOf={toRow}
        scope="direct"
      />
    </>
  );
}
