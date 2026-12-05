"use client";

import { ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

import type { NetworkEdgeKind } from "../../model/workspace/graph-network-edge-stroke";
import type { NetworkScene } from "../../model/workspace/graph-network-scene";

import {
  toNetworkAggregateKind,
  toNetworkEdgeStroke,
} from "../../model/workspace/graph-network-edge-stroke";

const NETWORK_LEGEND = {
  arrow: { head: "20,0.5 27,4 20,7.5", lineEnd: 21 },
  bar: "flex shrink-0 items-start gap-2 border-t border-border bg-card/80 px-2 py-1.5 sm:gap-3 sm:px-3",
  chevron:
    "transition-transform group-data-[state=open]/button:rotate-180 motion-reduce:transition-none",
  item: "flex shrink-0 items-center gap-1.5 text-xs whitespace-nowrap text-foreground",
  order: {
    focus: ["character", "pair", "direction", "memberLink", "groupLink", "neighbor", "count"],
    overview: ["group", "groupLink", "memberLink", "count"],
  },
  samplePairs: 3,
  swatch: "flex h-4 shrink-0 items-center justify-center rounded border text-xs",
  swatches: {
    character: "size-4 rounded-full border-border bg-muted",
    count: "min-w-5 rounded-full border-border bg-card px-1 font-semibold",
    group: "w-6 border-border bg-card",
    neighbor: "w-6 border-dashed border-muted-foreground bg-card",
  },
  trigger:
    "relative text-xs font-semibold text-muted-foreground after:absolute after:inset-x-0 after:-top-3 after:-bottom-1.5",
} as const;

export type NetworkLegendItem = "direction" | NetworkEdgeKind | NetworkLegendSwatch;

type GraphNetworkLegendProps = {
  items: readonly NetworkLegendItem[];
};

type NetworkLegendSwatch = keyof typeof NETWORK_LEGEND.swatches;

export function GraphNetworkLegend({ items }: GraphNetworkLegendProps) {
  const t = useTranslations("relationships.workspace.network.legend");
  const titleId = useId();

  return (
    <Collapsible className={NETWORK_LEGEND.bar} defaultOpen>
      <CollapsibleTrigger asChild>
        <Button className={NETWORK_LEGEND.trigger} size="sm" type="button" variant="ghost">
          <span id={titleId}>{t("title")}</span>
          <ChevronUp aria-hidden className={NETWORK_LEGEND.chevron} />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="min-w-0 flex-1 py-1.5">
        <ul aria-labelledby={titleId} className="flex flex-wrap gap-x-4 gap-y-1.5">
          {items.map((item) => (
            <LegendItem item={item} key={item} label={t(item)} />
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function toNetworkLegendItems(scene: NetworkScene): readonly NetworkLegendItem[] {
  const linkKinds = new Set(scene.links.map((link) => toNetworkAggregateKind(link)));
  const isFocus = scene.kind === "focus";
  const present = {
    character: isFocus,
    count: scene.links.length > 0,
    direction:
      isFocus && scene.connections.some((connection) => connection.direction.kind === "directed"),
    group: !isFocus,
    groupLink: linkKinds.has("groupLink"),
    memberLink: linkKinds.has("memberLink"),
    neighbor: isFocus && scene.neighbors.length > 0,
    pair: isFocus && scene.connections.length > 0,
  } satisfies Record<NetworkLegendItem, boolean>;
  const order: readonly NetworkLegendItem[] = NETWORK_LEGEND.order[scene.kind];
  return order.filter((item) => present[item]);
}

function isSwatch(item: NetworkLegendItem): item is NetworkLegendSwatch {
  return item in NETWORK_LEGEND.swatches;
}

function LegendDirectionItem({ label }: { label: string }) {
  const stroke = toNetworkEdgeStroke({ kind: "pair", pairCount: 1, state: "idle" });

  return (
    <li className={NETWORK_LEGEND.item}>
      <svg aria-hidden className="h-2 w-7 shrink-0 overflow-visible" viewBox="0 0 28 8">
        <line
          className="stroke-muted-foreground"
          strokeLinecap="round"
          strokeWidth={stroke.width}
          x1={1}
          x2={NETWORK_LEGEND.arrow.lineEnd}
          y1={4}
          y2={4}
        />
        <polygon className="fill-muted-foreground" points={NETWORK_LEGEND.arrow.head} />
      </svg>
      <span>{label}</span>
    </li>
  );
}

function LegendItem({ item, label }: { item: NetworkLegendItem; label: string }) {
  if (item === "direction") return <LegendDirectionItem label={label} />;
  if (isSwatch(item)) return <LegendSwatchItem kind={item} label={label} />;
  return <LegendLineItem kind={item} label={label} />;
}

function LegendLineItem({ kind, label }: { kind: NetworkEdgeKind; label: string }) {
  const stroke = toNetworkEdgeStroke({
    kind,
    pairCount: NETWORK_LEGEND.samplePairs,
    state: "idle",
  });

  return (
    <li className={NETWORK_LEGEND.item}>
      <svg aria-hidden className="h-2 w-7 shrink-0 overflow-visible" viewBox="0 0 28 8">
        <line
          className="stroke-muted-foreground"
          opacity={stroke.opacity}
          strokeDasharray={stroke.dash ?? undefined}
          strokeLinecap="round"
          strokeWidth={stroke.width}
          x1={1}
          x2={27}
          y1={4}
          y2={4}
        />
      </svg>
      <span>{label}</span>
    </li>
  );
}

function LegendSwatchItem({ kind, label }: { kind: NetworkLegendSwatch; label: string }) {
  return (
    <li className={NETWORK_LEGEND.item}>
      <span aria-hidden className={cn(NETWORK_LEGEND.swatch, NETWORK_LEGEND.swatches[kind])}>
        {kind === "count" ? NETWORK_LEGEND.samplePairs : null}
      </span>
      <span>{label}</span>
    </li>
  );
}
