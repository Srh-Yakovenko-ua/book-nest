import type { CharacterGraphClusterView, CharacterGraphEdgeView, Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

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
  insideGroupUndirected: makeRelationshipGraphEdge({
    directionality: "symmetric",
    id: "rel-inside-group-undirected",
    source: CHARACTERS.arya.id,
    target: CHARACTERS.jon.id,
    type: "sibling_of",
  }),
};

const SCENES = {
  focus: sceneOf({
    edges: [RELATIONS.insideGroup, RELATIONS.acrossGroups],
    focusGroupId: GROUP_IDS.north,
  }),
  focusWithoutNeighbors: sceneOf({ edges: [RELATIONS.insideGroup], focusGroupId: GROUP_IDS.north }),
  focusWithUndirectedPairs: sceneOf({
    edges: [RELATIONS.insideGroupUndirected],
    focusGroupId: GROUP_IDS.north,
  }),
  overview: sceneOf({ edges: [RELATIONS.insideGroup, RELATIONS.acrossGroups], focusGroupId: null }),
  overviewWithoutGroupLinks: sceneOf({ edges: [RELATIONS.insideGroup], focusGroupId: null }),
} as const;

function legendEntries(): string[] {
  return legendItems().map((item) => item.textContent ?? "");
}

function legendItems(): HTMLElement[] {
  return within(screen.getByRole("list", { name: copy.title })).getAllByRole("listitem");
}

function legendList(): Nullable<HTMLElement> {
  return screen.queryByRole("list", { name: copy.title });
}

function legendTrigger(): HTMLElement {
  return screen.getByRole("button", { name: copy.title });
}

function renderLegend(scene: NetworkScene) {
  return renderWithProviders(<GraphNetworkLegend items={toNetworkLegendItems(scene)} />);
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

  it("explains characters, direct links and their direction, external links, other groups and the pair count on a group map", () => {
    const labels = [
      copy.character,
      copy.pair,
      copy.direction,
      copy.memberLink,
      copy.neighbor,
      copy.count,
    ];

    renderLegend(SCENES.focus);

    expect(legendEntries()).toEqual(labels.map((label) => expect.stringContaining(label)));
  });

  it("leaves external links, other groups and the pair count out of a group map without neighbor groups", () => {
    renderLegend(SCENES.focusWithoutNeighbors);

    expect(legendEntries()).toEqual([copy.character, copy.pair, copy.direction]);
  });

  it("leaves the link direction out of a group map whose direct links all go both ways", () => {
    renderLegend(SCENES.focusWithUndirectedPairs);

    expect(legendEntries()).toEqual([copy.character, copy.pair]);
  });

  it("starts expanded behind a trigger that controls the entries", () => {
    renderLegend(SCENES.focus);

    const trigger = legendTrigger();
    const controlled = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(controlled).toContainElement(legendList());
  });

  it("collapses to the trigger alone on click and keeps focus on it", async () => {
    renderLegend(SCENES.focus);

    await userEvent.click(legendTrigger());

    expect(legendTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(legendTrigger()).toHaveFocus();
    expect(legendList()).not.toBeInTheDocument();
  });

  it("toggles from the keyboard with Enter and Space and keeps focus on the trigger", async () => {
    renderLegend(SCENES.focus);

    await userEvent.tab();
    expect(legendTrigger()).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    expect(legendTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(legendTrigger()).toHaveFocus();
    expect(legendList()).not.toBeInTheDocument();

    await userEvent.keyboard("[Space]");
    expect(legendTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(legendTrigger()).toHaveFocus();
    expect(legendList()).toBeVisible();
  });

  it.each([
    ["overview", SCENES.overview, [copy.group, copy.groupLink, copy.count]],
    [
      "group map",
      SCENES.focus,
      [copy.character, copy.pair, copy.direction, copy.memberLink, copy.neighbor, copy.count],
    ],
  ] as const)("keeps the %s entries after reopening", async (_, scene, labels) => {
    renderLegend(scene);

    await userEvent.click(legendTrigger());
    await userEvent.click(legendTrigger());

    expect(legendTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(legendEntries()).toEqual(labels.map((label) => expect.stringContaining(label)));
  });

  it("stays collapsed when the overview gives way to a group map", async () => {
    const { rerender } = renderLegend(SCENES.overview);

    await userEvent.click(legendTrigger());
    rerender(<GraphNetworkLegend items={toNetworkLegendItems(SCENES.focus)} />);

    expect(legendTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(legendList()).not.toBeInTheDocument();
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
