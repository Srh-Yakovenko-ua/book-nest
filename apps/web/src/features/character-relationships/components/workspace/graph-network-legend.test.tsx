import type { CharacterGraphClusterView, CharacterGraphEdgeView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import type { NetworkScene } from "../../model/workspace/graph-network-scene";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { buildNetworkIndex, toNetworkBucketId } from "../../model/workspace/graph-network-index";
import { buildNetworkScene } from "../../model/workspace/graph-network-scene";
import { GraphNetworkLegend, toNetworkLegendItems } from "./graph-network-legend";

const copy = messages.relationships.workspace.network.legend;

const GROUP_IDS = {
  north: "0d0d0d0d-0000-4000-8000-000000000001",
  south: "0d0d0d0d-0000-4000-8000-000000000002",
} as const;

const CLUSTERS: CharacterGraphClusterView[] = [
  { groupType: "family", id: GROUP_IDS.north, kind: "group", name: "North", size: 2 },
  { groupType: "family", id: GROUP_IDS.south, kind: "group", name: "South", size: 1 },
];

const CHARACTERS = {
  arya: makeRelationshipGraphNode({
    clusterId: GROUP_IDS.north,
    id: "0e0e0e0e-0000-4000-8000-000000000001",
    name: "Arya",
  }),
  cersei: makeRelationshipGraphNode({
    clusterId: GROUP_IDS.south,
    id: "0e0e0e0e-0000-4000-8000-000000000003",
    name: "Cersei",
  }),
  jon: makeRelationshipGraphNode({
    clusterId: GROUP_IDS.north,
    id: "0e0e0e0e-0000-4000-8000-000000000002",
    name: "Jon",
  }),
};

const RELATIONS = {
  acrossGroups: makeRelationshipGraphEdge({
    id: "rel-across-groups",
    source: CHARACTERS.arya.id,
    target: CHARACTERS.cersei.id,
  }),
  insideGroup: makeRelationshipGraphEdge({
    id: "rel-inside-group",
    source: CHARACTERS.arya.id,
    target: CHARACTERS.jon.id,
  }),
};

const SCENES = {
  focus: sceneOf({
    edges: [RELATIONS.insideGroup, RELATIONS.acrossGroups],
    focusGroupId: GROUP_IDS.north,
  }),
  focusWithoutNeighbors: sceneOf({ edges: [RELATIONS.insideGroup], focusGroupId: GROUP_IDS.north }),
  overview: sceneOf({ edges: [RELATIONS.insideGroup, RELATIONS.acrossGroups], focusGroupId: null }),
  overviewWithoutGroupLinks: sceneOf({ edges: [RELATIONS.insideGroup], focusGroupId: null }),
} as const;

function legendEntries(): string[] {
  return legendItems().map((item) => item.textContent ?? "");
}

function legendItems(): HTMLElement[] {
  return within(screen.getByRole("list", { name: copy.title })).getAllByRole("listitem");
}

function renderLegend(scene: NetworkScene) {
  renderWithProviders(<GraphNetworkLegend items={toNetworkLegendItems(scene)} />);
}

function sampleLine(label: string): Element {
  const item = legendItems().find((candidate) => candidate.textContent === label);
  if (item === undefined) throw new Error(`no legend entry labelled ${label}`);
  const line = item.querySelector("line");
  if (line === null) throw new Error(`no line sample in the ${label} entry`);
  return line;
}

function sceneOf({
  edges,
  focusGroupId,
}: {
  edges: CharacterGraphEdgeView[];
  focusGroupId: Nullable<string>;
}): NetworkScene {
  return buildNetworkScene({
    focusBucketId: focusGroupId === null ? null : toNetworkBucketId(focusGroupId),
    index: buildNetworkIndex({
      graph: makeRelationshipGraph({
        clusterBy: "group",
        clusters: CLUSTERS,
        edges,
        nodes: Object.values(CHARACTERS),
      }),
    }),
  });
}

describe("GraphNetworkLegend", () => {
  it("explains groups, the links between them and the pair count on the overview", () => {
    renderLegend(SCENES.overview);

    expect(legendEntries()).toEqual(
      [copy.group, copy.groupLink, copy.count].map((label) => expect.stringContaining(label)),
    );
  });

  it("explains only groups on an overview without links between groups", () => {
    renderLegend(SCENES.overviewWithoutGroupLinks);

    expect(legendEntries()).toEqual([copy.group]);
  });

  it("explains characters, direct and external links, other groups and the pair count on a group map", () => {
    renderLegend(SCENES.focus);

    expect(legendEntries()).toEqual(
      [copy.character, copy.pair, copy.memberLink, copy.neighbor, copy.count].map((label) =>
        expect.stringContaining(label),
      ),
    );
  });

  it("leaves external links, other groups and the pair count out of a group map without neighbor groups", () => {
    renderLegend(SCENES.focusWithoutNeighbors);

    expect(legendEntries()).toEqual([copy.character, copy.pair]);
  });

  it("stays open without a button to collapse it", () => {
    renderLegend(SCENES.focus);

    expect(screen.getByRole("list", { name: copy.title })).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("draws the external link sample dashed", () => {
    renderLegend(SCENES.focus);

    expect(sampleLine(copy.memberLink)).toHaveAttribute("stroke-dasharray", "6 6");
  });

  it.each([
    ["direct link on a group map", copy.pair, SCENES.focus],
    ["link between groups on the overview", copy.groupLink, SCENES.overview],
  ] as const)("draws the %s sample solid", (_, label, scene) => {
    renderLegend(scene);

    expect(sampleLine(label)).not.toHaveAttribute("stroke-dasharray");
  });
});
