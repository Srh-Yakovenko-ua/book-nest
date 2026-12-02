import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import type { GraphPersonMode } from "../../model/workspace/graph-workspace-params";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { EMPTY_GENEALOGY_EXPANSION } from "../../model/workspace/graph-genealogy-scene";
import { EMPTY_NETWORK_EXPANSION } from "../../model/workspace/graph-network-scene";
import { EMPTY_PERSON_EXPANSION } from "../../model/workspace/graph-person-scene";
import { TREE_SCENE } from "../../model/workspace/graph-tree-scene";
import { loadGraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import { buildGraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import { useGraphCounterText } from "./use-graph-counter-text";

const CHARACTER = {
  ciri: "c1c1c1c1-0000-4000-8000-000000000001",
  geralt: "9e9e9e9e-0000-4000-8000-000000000002",
  yennefer: "e1e1e1e1-0000-4000-8000-000000000003",
} as const;

const translateCounters = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.counters",
});

const PERSON_PRESENTATION = buildGraphWorkspacePresentation({
  data: {
    graph: makeRelationshipGraph({
      edges: [
        makeRelationshipGraphEdge({
          id: "e1e1e1e1-0000-4000-8000-000000000001",
          source: CHARACTER.geralt,
          target: CHARACTER.ciri,
        }),
        makeRelationshipGraphEdge({
          id: "e2e2e2e2-0000-4000-8000-000000000002",
          source: CHARACTER.ciri,
          target: CHARACTER.geralt,
        }),
        makeRelationshipGraphEdge({
          id: "e3e3e3e3-0000-4000-8000-000000000003",
          source: CHARACTER.geralt,
          target: CHARACTER.yennefer,
        }),
      ],
      nodes: Object.values(CHARACTER).map((id) => makeRelationshipGraphNode({ id })),
    }),
    kind: "graph",
  },
  genealogy: EMPTY_GENEALOGY_EXPANSION,
  network: EMPTY_NETWORK_EXPANSION,
  networkFocus: null,
  params: loadGraphWorkspaceParams(new URLSearchParams({ characterId: CHARACTER.geralt })),
  person: EMPTY_PERSON_EXPANSION,
  treeOptions: TREE_SCENE.defaultOptions,
});

function counterTextIn(personMode: GraphPersonMode) {
  const { result } = renderHook(
    () => useGraphCounterText({ personMode, presentation: PERSON_PRESENTATION }),
    { wrapper },
  );
  return result.current;
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="uk" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

describe("useGraphCounterText for the person view", () => {
  it("sums up the characters, pairs and relationships on the map", () => {
    expect(counterTextIn("map")).toBe(
      translateCounters("person", { nodes: 3, pairs: 2, relationships: 3 }),
    );
  });

  it("sums up the characters, pairs and relationships in the list instead of on the map", () => {
    expect(counterTextIn("list")).toBe(
      translateCounters("personList", { nodes: 3, pairs: 2, relationships: 3 }),
    );
  });
});
