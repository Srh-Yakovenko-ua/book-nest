"use client";

import type { CharacterGraphEdgeView, CharacterGraphNodeView, Nullable } from "@app/shared";

import { ArrowLeftRight, ChevronRight, EyeOff, MapIcon, UsersRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";
import type { GraphNetworkListSnapshot } from "../../model/workspace/graph-network-panel-memory";
import type {
  GraphNetworkAggregateEnd,
  GraphNetworkAggregateEnds,
} from "./graph-network-panel-target";

import { toRelationshipPairEdge } from "../../model/relationship-pair-presentation";
import {
  type RelationshipPairTone,
  useRelationshipPairLabel,
} from "../../model/use-relationship-pair-label";
import { GraphNetworkPanelList } from "./graph-network-panel-list";
import { NETWORK_PANEL_STYLES } from "./graph-network-panel-styles";
import { GraphPersonToneChip } from "./graph-person-relation-chip";

const AGGREGATE_DETAILS = {
  arrow: "ml-3 size-4 shrink-0 text-muted-foreground @xs/aggregate:ml-0",
  end: "flex min-w-0 items-center gap-2.5 @xs/aggregate:flex-1",
  endName: "font-heading text-base sm:text-lg leading-tight font-semibold break-words text-ink",
  ends: "flex min-w-0 flex-col gap-1.5 @xs/aggregate:flex-row @xs/aggregate:items-center @xs/aggregate:gap-2",
  labelSeparator: ", ",
  pairCount: "font-heading text-2xl font-bold text-ink tabular-nums",
  summary: "@container/aggregate flex flex-col gap-2",
} as const;

export type GraphNetworkAggregateExplore = {
  kind: NetworkBucketLabel["kind"];
  label: string;
  onExplore: () => void;
};

export type GraphNetworkAggregatePair = {
  connectionId: string;
  edges: readonly CharacterGraphEdgeView[];
  first: CharacterGraphNodeView;
  second: CharacterGraphNodeView;
};

type AggregatePairRow = GraphNetworkAggregatePair & { chips: readonly PairChip[] };

type GraphNetworkAggregateDetailsProps = {
  ends: GraphNetworkAggregateEnds;
  explore: readonly GraphNetworkAggregateExplore[];
  hasMaskedDetails: boolean;
  initial: Nullable<GraphNetworkListSnapshot>;
  isPartial: boolean;
  onOpenConnection: (input: { connectionId: string; list: GraphNetworkListSnapshot }) => void;
  pairCount: number;
  pairs: readonly GraphNetworkAggregatePair[];
};

type PairChip = { key: string; label: string; tone: RelationshipPairTone };

export function GraphNetworkAggregateDetails({
  ends,
  explore,
  hasMaskedDetails,
  initial,
  isPartial,
  onOpenConnection,
  pairCount,
  pairs,
}: GraphNetworkAggregateDetailsProps) {
  const t = useTranslations("relationships.workspace.networkPanel.aggregate");
  const tScope = useTranslations("relationships.workspace.network.stats.scope");
  const locale = useLocale();
  const toPairLabel = useRelationshipPairLabel();

  function toChips(pair: GraphNetworkAggregatePair): PairChip[] {
    const chips = pair.edges.map((edge): PairChip => {
      const label = toPairLabel({
        edge: toRelationshipPairEdge(edge),
        first: pair.first,
        second: pair.second,
      });
      return { key: `${label.tone}:${label.title}`, label: label.title, tone: label.tone };
    });
    const unique = chips.filter(
      (chip, index) => chips.findIndex((other) => other.key === chip.key) === index,
    );
    return [
      ...unique.filter((chip) => chip.tone !== "masked"),
      ...unique.filter((chip) => chip.tone === "masked"),
    ];
  }

  const rows = pairs.map((pair): AggregatePairRow => ({ ...pair, chips: toChips(pair) }));

  return (
    <>
      <div className={AGGREGATE_DETAILS.summary}>
        <h3 className="min-w-0 font-sans">
          <span className="sr-only">
            {t("title", { source: ends.first.label, target: ends.second.label })}
          </span>
          <span aria-hidden className={AGGREGATE_DETAILS.ends}>
            <AggregateEnd end={ends.first} />
            <ArrowLeftRight className={AGGREGATE_DETAILS.arrow} />
            <AggregateEnd end={ends.second} />
          </span>
        </h3>
        <p className="text-sm text-muted-foreground">
          {t.rich("pairCount", {
            accent: (chunks) => <span className={AGGREGATE_DETAILS.pairCount}>{chunks}</span>,
            count: pairCount,
            formatted: formatNumber(pairCount, locale),
          })}
        </p>
        {isPartial ? <p className="text-xs text-muted-foreground">{tScope("partial")}</p> : null}
      </div>
      {explore.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          {explore.map((action, index) => (
            <Button
              className="w-full"
              key={index}
              onClick={action.onExplore}
              size="card"
              type="button"
              variant="outline"
            >
              <MapIcon aria-hidden />
              <TruncatedText text={t("goToGroup", { group: action.label, kind: action.kind })} />
            </Button>
          ))}
        </div>
      )}
      {hasMaskedDetails ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <EyeOff aria-hidden className="size-4 shrink-0" />
          {t("masked")}
        </p>
      ) : null}
      <GraphNetworkPanelList
        emptyText={t("pairs.empty")}
        initial={initial}
        isPartial={isPartial}
        items={rows}
        keyOf={(item) => item.connectionId}
        namesOf={(item) => [
          item.first.displayName,
          item.first.name,
          item.second.displayName,
          item.second.name,
          ...item.chips.map((chip) => chip.label),
        ]}
        preview={null}
        renderItem={(item, row) => {
          const names = t("pairs.names", {
            first: item.first.displayName,
            second: item.second.displayName,
          });
          return (
            <button
              aria-label={t("pairs.open", {
                label: item.chips.map((chip) => chip.label).join(AGGREGATE_DETAILS.labelSeparator),
                names,
              })}
              className={NETWORK_PANEL_STYLES.row}
              onClick={() =>
                onOpenConnection({ connectionId: item.connectionId, list: row.snapshot() })
              }
              type="button"
            >
              <span aria-hidden className="flex shrink-0 -space-x-2">
                <PairAvatar node={item.first} />
                <PairAvatar node={item.second} />
              </span>
              <span className={NETWORK_PANEL_STYLES.rowParts.body}>
                <TruncatedText
                  className={NETWORK_PANEL_STYLES.rowParts.name}
                  lines={2}
                  text={names}
                />
                <span className="flex min-w-0 flex-wrap gap-1">
                  {item.chips.map((chip) => (
                    <GraphPersonToneChip key={chip.key} label={chip.label} tone={chip.tone} />
                  ))}
                </span>
              </span>
              <ChevronRight aria-hidden className={NETWORK_PANEL_STYLES.rowParts.chevron} />
            </button>
          );
        }}
        searchLabel={t("pairs.search")}
        title={t("pairs.title")}
        unit="pairs"
      />
    </>
  );
}

function AggregateEnd({ end }: { end: GraphNetworkAggregateEnd }) {
  return (
    <span className={AGGREGATE_DETAILS.end}>
      {end.kind === "character" ? (
        <Avatar className="border-2 border-card" size="lg">
          {end.node.displayMedia === null ? null : (
            <AvatarImage alt="" className="object-cover" src={end.node.displayMedia.urls.thumb} />
          )}
          <AvatarFallback>{end.node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
      ) : (
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            NETWORK_PANEL_STYLES.groupIcon[end.bucket.label.kind],
          )}
        >
          <UsersRound className="size-5" />
        </span>
      )}
      <TruncatedText className={AGGREGATE_DETAILS.endName} lines={2} text={end.label} />
    </span>
  );
}

function PairAvatar({ node }: { node: CharacterGraphNodeView }) {
  return (
    <Avatar className="border-2 border-card">
      {node.displayMedia === null ? null : (
        <AvatarImage alt="" src={node.displayMedia.urls.thumb} />
      )}
      <AvatarFallback>{node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
