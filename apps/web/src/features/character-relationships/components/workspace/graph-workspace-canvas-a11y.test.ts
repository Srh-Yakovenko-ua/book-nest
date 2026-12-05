import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import type { GraphPresentationCluster } from "../../model/workspace/graph-workspace-presentation";

import { toGraphCanvasA11yCopy } from "./graph-workspace-canvas-a11y";

const copy = messages.relationships.workspace.canvas;

const translateCanvas = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.canvas",
});

const CLUSTERS = {
  neighbors: clustersWith(["neighbor", "neighbor"]),
  none: clustersWith([]),
  overview: clustersWith(["overview", "overview"]),
} as const;

function clustersWith(
  roles: readonly GraphPresentationCluster["role"][],
): ReadonlyMap<string, Pick<GraphPresentationCluster, "role">> {
  return new Map(roles.map((role, index) => [`cluster-${index}`, { role }] as const));
}

function descriptionsOf(input: Parameters<typeof toGraphCanvasA11yCopy>[0]) {
  const keys = toGraphCanvasA11yCopy(input);
  return { edge: translateCanvas(keys.edge), node: translateCanvas(keys.node) };
}

describe("toGraphCanvasA11yCopy", () => {
  it("describes group nodes on the network overview", () => {
    expect(descriptionsOf({ clusters: CLUSTERS.overview, isNetwork: true })).toEqual({
      edge: copy.a11yNetwork.edge,
      node: copy.a11yNetwork.overviewNode,
    });
  });

  it.each([
    ["with neighbor groups", CLUSTERS.neighbors],
    ["without neighbor groups", CLUSTERS.none],
  ] as const)("describes the selected node on a group map %s", (_, clusters) => {
    expect(descriptionsOf({ clusters, isNetwork: true })).toEqual({
      edge: copy.a11yNetwork.edge,
      node: copy.a11yNetwork.focusNode,
    });
  });

  it.each([
    ["without clusters", CLUSTERS.none],
    ["beside overview clusters", CLUSTERS.overview],
  ] as const)("keeps the character text on a person or tree canvas %s", (_, clusters) => {
    expect(descriptionsOf({ clusters, isNetwork: false })).toEqual({
      edge: copy.a11yEdge,
      node: copy.a11yNode,
    });
  });
});
