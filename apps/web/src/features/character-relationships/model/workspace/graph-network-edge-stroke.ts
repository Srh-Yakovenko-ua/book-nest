import type { Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import { isNetworkClusterId } from "./graph-network-index";

export type NetworkEdgeKind = "groupLink" | "memberLink" | "pair";

export type NetworkEdgeState = "dimmed" | "emphasized" | "idle" | "selected";

export type NetworkEdgeStroke = {
  count: NetworkEdgeCount;
  dash: Nullable<string>;
  opacity: number;
  tone: NetworkEdgeTone;
  width: number;
};

type NetworkEdgeCount = "always" | "details" | "hidden" | "pinned";

type NetworkEdgeTone = "accent" | "muted" | "neutral";

export const NETWORK_EDGE_STROKE = {
  boost: { emphasized: 0.75, selected: 1.5 },
  dash: { groupLink: null, memberLink: "6 6", pair: null },
  dimmed: { opacity: 0.7, width: 1.25 },
  groupLinkWidth: { base: 1.5, max: 5, perDoubling: 0.75 },
  idleOpacity: { groupLink: 1, memberLink: 0.75, pair: 1 },
  width: { memberLink: 1.5, pair: 1.75 },
} as const satisfies {
  boost: Record<Extract<NetworkEdgeState, "emphasized" | "selected">, number>;
  dash: Record<NetworkEdgeKind, Nullable<string>>;
  dimmed: { opacity: number; width: number };
  groupLinkWidth: { base: number; max: number; perDoubling: number };
  idleOpacity: Record<NetworkEdgeKind, number>;
  width: Record<Exclude<NetworkEdgeKind, "groupLink">, number>;
};

export function toNetworkAggregateKind({
  sourceId,
  targetId,
}: {
  sourceId: string;
  targetId: string;
}): Exclude<NetworkEdgeKind, "pair"> {
  return isNetworkClusterId(sourceId) && isNetworkClusterId(targetId) ? "groupLink" : "memberLink";
}

export function toNetworkEdgeStroke({
  kind,
  pairCount,
  state,
}: {
  kind: NetworkEdgeKind;
  pairCount: number;
  state: NetworkEdgeState;
}): NetworkEdgeStroke {
  const dash = NETWORK_EDGE_STROKE.dash[kind];
  const count = toCount({ kind, state });
  const width = toWidth({ kind, pairCount });
  switch (state) {
    case "dimmed":
      return { count, dash, ...NETWORK_EDGE_STROKE.dimmed, tone: "muted" };
    case "emphasized":
    case "selected":
      return {
        count,
        dash,
        opacity: 1,
        tone: "accent",
        width: width + NETWORK_EDGE_STROKE.boost[state],
      };
    case "idle":
      return {
        count,
        dash,
        opacity: NETWORK_EDGE_STROKE.idleOpacity[kind],
        tone: "neutral",
        width,
      };
    default:
      return assertNever(state);
  }
}

function isHighlighted(state: NetworkEdgeState): boolean {
  return state === "emphasized" || state === "selected";
}

function toCount({
  kind,
  state,
}: {
  kind: NetworkEdgeKind;
  state: NetworkEdgeState;
}): NetworkEdgeCount {
  switch (kind) {
    case "groupLink":
      return isHighlighted(state) ? "pinned" : "always";
    case "memberLink":
      if (isHighlighted(state)) return "pinned";
      return state === "idle" ? "details" : "hidden";
    case "pair":
      return "hidden";
    default:
      return assertNever(kind);
  }
}

function toWidth({ kind, pairCount }: { kind: NetworkEdgeKind; pairCount: number }): number {
  if (kind !== "groupLink") return NETWORK_EDGE_STROKE.width[kind];
  const { base, max, perDoubling } = NETWORK_EDGE_STROKE.groupLinkWidth;
  return Math.min(max, base + Math.log2(Math.max(1, pairCount)) * perDoubling);
}
