import type { Nullable } from "@app/shared";

import type { GraphConnection } from "./graph-connections";
import type { GraphPersonEmphasis, GraphPersonFocus } from "./graph-person-emphasis";
import type { GraphPersonHover } from "./graph-person-hover";
import type { GraphPairSemantics } from "./graph-person-semantics";
import type { PersonPredecessors } from "./graph-person-skeleton";

import { toGraphPersonCenterRoute } from "./graph-person-center-route";
import { toGraphPersonLabelPairIds } from "./graph-person-semantics";

export type GraphPersonActiveFocus = {
  focus: GraphPersonFocus;
  lineAnchorId: Nullable<string>;
};

export type GraphPersonFocusView = {
  emphasis: Nullable<GraphPersonEmphasis>;
  labelPairIds: ReadonlySet<string>;
  lineIds: ReadonlySet<string>;
};

type ActiveGraphPersonFocus = NonNullable<GraphPersonFocus>;

type GraphPersonFocusInput = {
  baseLineIds: ReadonlySet<string>;
  connections: readonly GraphConnection[];
  predecessorById: PersonPredecessors;
  rootId: string;
  semantics: ReadonlyMap<string, GraphPairSemantics>;
};

export function toGraphPersonActiveFocus({
  hover,
  isLive,
  panel = null,
  selection,
}: {
  hover: Pick<GraphPersonHover, "focus" | "lineAnchorId">;
  isLive: (focus: ActiveGraphPersonFocus) => boolean;
  panel?: GraphPersonFocus;
  selection: GraphPersonFocus;
}): GraphPersonActiveFocus {
  if (panel !== null && isLive(panel)) {
    const anchorId = selection?.kind === "character" && isLive(selection) ? selection.id : null;
    return { focus: panel, lineAnchorId: anchorId };
  }
  if (selection !== null && isLive(selection)) return { focus: selection, lineAnchorId: null };
  if (hover.focus === null || !isLive(hover.focus)) return { focus: null, lineAnchorId: null };
  const isAnchorLive =
    hover.lineAnchorId !== null && isLive({ id: hover.lineAnchorId, kind: "character" });
  return { focus: hover.focus, lineAnchorId: isAnchorLive ? hover.lineAnchorId : null };
}

export function toGraphPersonFocusView({
  focus,
  lineAnchorId = null,
  ...input
}: GraphPersonFocusInput & {
  focus: GraphPersonFocus;
  lineAnchorId?: Nullable<string>;
}): GraphPersonFocusView {
  if (focus === null) return toIdleView(input.baseLineIds);
  if (focus.kind === "connection") {
    return toPairView({ ...input, connectionId: focus.id, lineAnchorId });
  }
  return toCharacterView({ ...input, characterId: focus.id });
}

function toCharacterView({
  characterId,
  connections,
  predecessorById,
  rootId,
  semantics,
}: GraphPersonFocusInput & { characterId: string }): GraphPersonFocusView {
  const incident = connections.filter(
    (connection) => connection.sourceId === characterId || connection.targetId === characterId,
  );
  const route = toGraphPersonCenterRoute({ characterId, connections, predecessorById, rootId });
  const connectionIds = new Set([
    ...incident.map((connection) => connection.id),
    ...route.map((link) => link.connectionId),
  ]);
  return {
    emphasis: {
      characterIds: new Set([
        characterId,
        ...incident.flatMap((connection) => [connection.sourceId, connection.targetId]),
        ...route.map((link) => link.toId),
      ]),
      connectionIds,
    },
    labelPairIds: toGraphPersonLabelPairIds({ pairIds: connectionIds, semantics }),
    lineIds: connectionIds,
  };
}

function toIdleView(baseLineIds: ReadonlySet<string>): GraphPersonFocusView {
  return { emphasis: null, labelPairIds: new Set(), lineIds: baseLineIds };
}

function toPairView({
  connectionId,
  lineAnchorId,
  ...input
}: GraphPersonFocusInput & {
  connectionId: string;
  lineAnchorId: Nullable<string>;
}): GraphPersonFocusView {
  const { baseLineIds, connections, semantics } = input;
  const connection = connections.find((entry) => entry.id === connectionId);
  if (connection === undefined) return toIdleView(baseLineIds);
  const connectionIds = new Set([connection.id]);
  const keptLineIds =
    lineAnchorId === null
      ? baseLineIds
      : toCharacterView({ ...input, characterId: lineAnchorId }).lineIds;
  return {
    emphasis: {
      characterIds: new Set([connection.sourceId, connection.targetId]),
      connectionIds,
    },
    labelPairIds: toGraphPersonLabelPairIds({ pairIds: connectionIds, semantics }),
    lineIds: new Set([...keptLineIds, connection.id]),
  };
}
