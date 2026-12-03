import type { CharacterGraphEdgeView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GraphPersonFocus } from "./graph-person-emphasis";
import type { GraphPersonActiveFocus } from "./graph-person-focus";
import type { PersonPredecessors } from "./graph-person-skeleton";

import { makeRelationshipGraphEdge } from "../relationships.fixtures";
import { toGraphConnectionId, toGraphConnections } from "./graph-connections";
import { toGraphPersonActiveFocus, toGraphPersonFocusView } from "./graph-person-focus";
import { toGraphPairSemanticsById } from "./graph-person-semantics";

const ROOT = "root";

const PAIR = {
  annaBoris: toGraphConnectionId("anna", "boris"),
  annaClara: toGraphConnectionId("anna", "clara"),
  borisClara: toGraphConnectionId("boris", "clara"),
  borisOlena: toGraphConnectionId("boris", "olena"),
  claraDmytro: toGraphConnectionId("clara", "dmytro"),
  dmytroOlena: toGraphConnectionId("dmytro", "olena"),
  rootAnna: toGraphConnectionId(ROOT, "anna"),
  rootBoris: toGraphConnectionId(ROOT, "boris"),
} as const;

const SCENE_EDGES = [
  relationship(ROOT, "anna"),
  relationship(ROOT, "boris"),
  relationship("anna", "clara"),
  relationship("boris", "clara"),
  relationship("clara", "dmytro"),
  relationship("olena", "dmytro", { typeHidden: true }),
  relationship("boris", "olena"),
  relationship("anna", "boris"),
];

const PREDECESSORS: PersonPredecessors = new Map([
  ["anna", ROOT],
  ["boris", ROOT],
  ["clara", "anna"],
  ["dmytro", "clara"],
  ["olena", "boris"],
]);

const PRIMARY_LINE_IDS: ReadonlySet<string> = new Set([
  PAIR.annaClara,
  PAIR.borisOlena,
  PAIR.claraDmytro,
  PAIR.rootAnna,
  PAIR.rootBoris,
]);

const LIVE_IDS: ReadonlySet<string> = new Set(["anna", "boris", PAIR.annaBoris]);

const FOCUS = {
  anna: { id: "anna", kind: "character" },
  boris: { id: "boris", kind: "character" },
  ghost: { id: "ghost", kind: "character" },
  ghostPair: { id: toGraphConnectionId("ghost", "anna"), kind: "connection" },
  pair: { id: PAIR.annaBoris, kind: "connection" },
} as const satisfies Record<string, GraphPersonFocus>;

describe("toGraphPersonActiveFocus", () => {
  it.each<{
    expected: GraphPersonFocus;
    hover: GraphPersonFocus;
    label: string;
    selection: GraphPersonFocus;
  }>([
    {
      expected: FOCUS.anna,
      hover: FOCUS.boris,
      label: "a live selection wins over a live hover",
      selection: FOCUS.anna,
    },
    {
      expected: FOCUS.anna,
      hover: null,
      label: "a live selection holds without a hover",
      selection: FOCUS.anna,
    },
    {
      expected: FOCUS.boris,
      hover: FOCUS.boris,
      label: "a selection gone from the scene yields to the hover",
      selection: FOCUS.ghost,
    },
    {
      expected: FOCUS.pair,
      hover: FOCUS.pair,
      label: "a hovered pair focuses the map without a selection",
      selection: null,
    },
    {
      expected: null,
      hover: FOCUS.ghostPair,
      label: "a hover gone from the scene leaves the map idle",
      selection: null,
    },
    {
      expected: null,
      hover: FOCUS.ghost,
      label: "a selection and a hover both gone from the scene leave the map idle",
      selection: FOCUS.ghostPair,
    },
  ])("$label", ({ expected, hover, selection }) => {
    const active = toGraphPersonActiveFocus({
      hover: { focus: hover, lineAnchorId: null },
      isLive: (entry) => LIVE_IDS.has(entry.id),
      selection,
    });

    expect(active).toEqual({ focus: expected, lineAnchorId: null });
  });

  it.each<{
    expected: GraphPersonActiveFocus;
    hover: GraphPersonActiveFocus;
    label: string;
    selection: GraphPersonFocus;
  }>([
    {
      expected: { focus: FOCUS.pair, lineAnchorId: "anna" },
      hover: { focus: FOCUS.pair, lineAnchorId: "anna" },
      label: "keeps the anchor of a hovered pair while the anchor is in the scene",
      selection: null,
    },
    {
      expected: { focus: FOCUS.pair, lineAnchorId: null },
      hover: { focus: FOCUS.pair, lineAnchorId: "ghost" },
      label: "drops an anchor gone from the scene and keeps the hovered pair",
      selection: null,
    },
    {
      expected: { focus: FOCUS.boris, lineAnchorId: null },
      hover: { focus: FOCUS.pair, lineAnchorId: "anna" },
      label: "drops the anchor when a live selection wins",
      selection: FOCUS.boris,
    },
    {
      expected: { focus: null, lineAnchorId: null },
      hover: { focus: FOCUS.ghostPair, lineAnchorId: "anna" },
      label: "drops a live anchor when the hovered pair is gone from the scene",
      selection: null,
    },
  ])("$label", ({ expected, hover, selection }) => {
    const active = toGraphPersonActiveFocus({
      hover,
      isLive: (entry) => LIVE_IDS.has(entry.id),
      selection,
    });

    expect(active).toEqual(expected);
  });

  it.each<{
    expected: GraphPersonActiveFocus;
    hover: GraphPersonActiveFocus;
    label: string;
    panel: GraphPersonFocus;
    selection: GraphPersonFocus;
  }>([
    {
      expected: { focus: FOCUS.pair, lineAnchorId: "anna" },
      hover: { focus: null, lineAnchorId: null },
      label: "a live panel pair wins over the selection and anchors the selected character's lines",
      panel: FOCUS.pair,
      selection: FOCUS.anna,
    },
    {
      expected: { focus: FOCUS.pair, lineAnchorId: null },
      hover: { focus: FOCUS.boris, lineAnchorId: null },
      label: "a live panel pair wins over a map hover",
      panel: FOCUS.pair,
      selection: null,
    },
    {
      expected: { focus: FOCUS.pair, lineAnchorId: null },
      hover: { focus: null, lineAnchorId: null },
      label: "a live panel pair anchors no lines for a selection gone from the scene",
      panel: FOCUS.pair,
      selection: FOCUS.ghost,
    },
    {
      expected: { focus: FOCUS.anna, lineAnchorId: null },
      hover: { focus: FOCUS.boris, lineAnchorId: null },
      label: "a panel pair gone from the scene leaves the selection in charge",
      panel: FOCUS.ghostPair,
      selection: FOCUS.anna,
    },
    {
      expected: { focus: FOCUS.pair, lineAnchorId: "anna" },
      hover: { focus: FOCUS.pair, lineAnchorId: "anna" },
      label: "a panel pair gone from the scene leaves a hovered pair with its anchor",
      panel: FOCUS.ghostPair,
      selection: null,
    },
  ])("$label", ({ expected, hover, panel, selection }) => {
    const active = toGraphPersonActiveFocus({
      hover,
      isLive: (entry) => LIVE_IDS.has(entry.id),
      panel,
      selection,
    });

    expect(active).toEqual(expected);
  });
});

describe("a panel row pair over a selected character", () => {
  it("keeps the selected character's lines drawn with the panel pair", () => {
    const view = panelFocusViewOf({ connectionId: PAIR.claraDmytro, selectedId: "clara" });
    const claraLines = [PAIR.annaClara, PAIR.borisClara, PAIR.claraDmytro, PAIR.rootAnna];

    expect(view.lineIds).toEqual(new Set(claraLines));
  });

  it("emphasises only the panel pair and its two ends instead of the selection", () => {
    const view = panelFocusViewOf({ connectionId: PAIR.claraDmytro, selectedId: "clara" });

    expect(view.emphasis).toEqual({
      characterIds: new Set(["clara", "dmytro"]),
      connectionIds: new Set([PAIR.claraDmytro]),
    });
  });
});

describe("toGraphPersonFocusView", () => {
  it("keeps the current mode lines, with no emphasis and no labels, while idle", () => {
    expect(focusViewOf({ focus: null })).toEqual({
      emphasis: null,
      labelPairIds: new Set(),
      lineIds: PRIMARY_LINE_IDS,
    });
  });

  it.each<{ characterId: string; lineIds: string[] }>([
    { characterId: ROOT, lineIds: [PAIR.rootAnna, PAIR.rootBoris] },
    {
      characterId: "clara",
      lineIds: [PAIR.annaClara, PAIR.borisClara, PAIR.claraDmytro, PAIR.rootAnna],
    },
    {
      characterId: "dmytro",
      lineIds: [PAIR.claraDmytro, PAIR.dmytroOlena, PAIR.annaClara, PAIR.rootAnna],
    },
    {
      characterId: "olena",
      lineIds: [PAIR.borisOlena, PAIR.dmytroOlena, PAIR.rootBoris],
    },
  ])(
    "draws only the pairs of $characterId and its path to the root",
    ({ characterId, lineIds }) => {
      const view = focusViewOf({ focus: { id: characterId, kind: "character" } });

      expect(view.lineIds).toEqual(new Set(lineIds));
    },
  );

  it.each<{ characterId: string; emphasisedIds: string[] }>([
    { characterId: "dmytro", emphasisedIds: ["dmytro", "clara", "olena", "anna", ROOT] },
    { characterId: "olena", emphasisedIds: ["olena", "boris", "dmytro", ROOT] },
  ])(
    "emphasises $characterId, its neighbours and its chain to the root",
    ({ characterId, emphasisedIds }) => {
      const view = focusViewOf({ focus: { id: characterId, kind: "character" } });

      expect(view.emphasis?.characterIds).toEqual(new Set(emphasisedIds));
    },
  );

  it("labels the visible pairs in focus and never the masked one", () => {
    const view = focusViewOf({ focus: { id: "dmytro", kind: "character" } });

    expect(view.labelPairIds).toEqual(new Set([PAIR.annaClara, PAIR.claraDmytro, PAIR.rootAnna]));
  });

  it.each([
    { labelled: 8, pairs: 8 },
    { labelled: 0, pairs: 9 },
  ])("labels $labelled pairs when the focus holds $pairs pairs", ({ labelled, pairs }) => {
    const edges = Array.from({ length: pairs }, (_, index) =>
      relationship(ROOT, `neighbour-${index}`),
    );

    const view = focusViewOf({
      baseLineIds: new Set(),
      edges,
      focus: { id: ROOT, kind: "character" },
      predecessorById: new Map(),
    });

    expect(view.labelPairIds.size).toBe(labelled);
  });

  it("adds a focused pair the current mode hides to the lines of the current mode", () => {
    const view = focusViewOf({ focus: { id: PAIR.borisClara, kind: "connection" } });

    expect(view.lineIds).toEqual(new Set([...PRIMARY_LINE_IDS, PAIR.borisClara]));
  });

  it("emphasises a focused pair and its two ends", () => {
    const view = focusViewOf({ focus: { id: PAIR.borisClara, kind: "connection" } });

    expect(view.emphasis).toEqual({
      characterIds: new Set(["boris", "clara"]),
      connectionIds: new Set([PAIR.borisClara]),
    });
  });

  it.each<{ connectionId: string; label: string; labelled: string[] }>([
    { connectionId: PAIR.borisClara, label: "labels a visible", labelled: [PAIR.borisClara] },
    { connectionId: PAIR.dmytroOlena, label: "never labels a masked", labelled: [] },
  ])("$label focused pair", ({ connectionId, labelled }) => {
    const view = focusViewOf({ focus: { id: connectionId, kind: "connection" } });

    expect(view.labelPairIds).toEqual(new Set(labelled));
  });

  it.each<{ lineAnchorId: string; lineIds: string[] }>([
    {
      lineAnchorId: "clara",
      lineIds: [PAIR.annaClara, PAIR.borisClara, PAIR.claraDmytro, PAIR.rootAnna],
    },
    {
      lineAnchorId: "anna",
      lineIds: [PAIR.rootAnna, PAIR.annaClara, PAIR.annaBoris, PAIR.borisClara],
    },
  ])(
    "keeps the lines of the $lineAnchorId anchor plus the focused pair",
    ({ lineAnchorId, lineIds }) => {
      const view = focusViewOf({
        focus: { id: PAIR.borisClara, kind: "connection" },
        lineAnchorId,
      });

      expect(view.lineIds).toEqual(new Set(lineIds));
    },
  );

  it("emphasises only the anchored pair and its two ends", () => {
    const view = focusViewOf({
      focus: { id: PAIR.borisClara, kind: "connection" },
      lineAnchorId: "anna",
    });

    expect(view.emphasis).toEqual({
      characterIds: new Set(["boris", "clara"]),
      connectionIds: new Set([PAIR.borisClara]),
    });
  });

  it("labels only the anchored pair", () => {
    const view = focusViewOf({
      focus: { id: PAIR.borisClara, kind: "connection" },
      lineAnchorId: "anna",
    });

    expect(view.labelPairIds).toEqual(new Set([PAIR.borisClara]));
  });

  it("stays idle when the focused pair is not in the scene", () => {
    const view = focusViewOf({
      focus: { id: toGraphConnectionId("ghost", ROOT), kind: "connection" },
    });

    expect(view).toEqual({ emphasis: null, labelPairIds: new Set(), lineIds: PRIMARY_LINE_IDS });
  });
});

function focusViewOf({
  baseLineIds = PRIMARY_LINE_IDS,
  edges = SCENE_EDGES,
  focus,
  lineAnchorId = null,
  predecessorById = PREDECESSORS,
}: {
  baseLineIds?: ReadonlySet<string>;
  edges?: readonly CharacterGraphEdgeView[];
  focus: GraphPersonFocus;
  lineAnchorId?: Nullable<string>;
  predecessorById?: PersonPredecessors;
}) {
  const connections = toGraphConnections(edges);
  return toGraphPersonFocusView({
    baseLineIds,
    connections,
    focus,
    lineAnchorId,
    predecessorById,
    rootId: ROOT,
    semantics: toGraphPairSemanticsById({ connections, edges }),
  });
}

function panelFocusViewOf({
  connectionId,
  selectedId,
}: {
  connectionId: string;
  selectedId: string;
}) {
  const active = toGraphPersonActiveFocus({
    hover: { focus: null, lineAnchorId: null },
    isLive: () => true,
    panel: { id: connectionId, kind: "connection" },
    selection: { id: selectedId, kind: "character" },
  });
  return focusViewOf({ focus: active.focus, lineAnchorId: active.lineAnchorId });
}

function relationship(
  source: string,
  target: string,
  overrides: Partial<CharacterGraphEdgeView> = {},
): CharacterGraphEdgeView {
  return makeRelationshipGraphEdge({
    ...overrides,
    id: `edge-${source}-${target}`,
    source,
    target,
  });
}
