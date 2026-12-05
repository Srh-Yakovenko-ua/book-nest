import { ReactFlowProvider } from "@xyflow/react";
import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";
import type { GraphPresentationCluster } from "../../model/workspace/graph-workspace-presentation";
import type { GraphNetworkCanvasScene } from "./graph-network-scene-context";
import type { GraphSceneValue } from "./graph-scene-context";

import { makeRelationshipGraph, RELATIONSHIP_FIXTURE } from "../../model/relationships.fixtures";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import { GraphClusterNode } from "./graph-cluster-node";
import { GraphNetworkSceneContext } from "./graph-network-scene-context";
import { GraphSceneContext } from "./graph-scene-context";
import { GRAPH_PERSON_CONTROLS_COVER } from "./use-graph-person-camera";

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.network.cluster",
});

const GROUP_NAME = "Lodge of Sorceresses";

const NEIGHBOR = {
  id: "cluster:group:lodge",
  key: "lodge",
  memberIds: [RELATIONSHIP_FIXTURE.yennefer.id, RELATIONSHIP_FIXTURE.ciri.id],
  pairs: 3,
} as const;

const LINKED_PAIRS = translate.markup("linkedPairs", {
  count: NEIGHBOR.pairs,
  value: (chunks: string) => chunks,
});

function renderNeighborCard(label: NetworkBucketLabel) {
  const cluster: GraphPresentationCluster = {
    bucket: { id: NEIGHBOR.id, key: NEIGHBOR.key, label, memberIds: NEIGHBOR.memberIds },
    focusPairCount: NEIGHBOR.pairs,
    role: "neighbor",
    summary: {
      externalPairCount: NEIGHBOR.pairs,
      internalPairCount: 0,
      isLinkedToUngrouped: false,
      linkedGroupCount: 1,
    },
  };
  const sceneValue: GraphSceneValue = {
    characters: new Map(),
    clusters: new Map([[NEIGHBOR.id, cluster]]),
    connections: new Map(),
    onAggregateOpen: vi.fn(),
    onBranchToggle: vi.fn(),
    onCharacterOpen: vi.fn(),
    onClusterOpen: vi.fn(),
    onConnectionOpen: vi.fn(),
    selection: null,
  };
  const networkScene: GraphNetworkCanvasScene = {
    aggregates: new Map(),
    badgeSpots: new Map(),
    connectionsList: null,
    cover: GRAPH_PERSON_CONTROLS_COVER["top-right"],
    emphasis: null,
    focusRequest: null,
    focusZone: null,
    index: buildNetworkIndex({ graph: makeRelationshipGraph() }),
    miniMap: null,
    onCameraChange: vi.fn(),
    onFocusSelected: null,
    onHoverChange: vi.fn(),
    onPaneSizeChange: vi.fn(),
    onResetMap: null,
    selectedEdgeIds: new Set(),
    statusId: "graph-network-status",
  };
  renderWithProviders(
    <ReactFlowProvider>
      <GraphSceneContext value={sceneValue}>
        <GraphNetworkSceneContext value={networkScene}>
          <GraphClusterNode
            data={{}}
            deletable={false}
            draggable={false}
            dragging={false}
            id={NEIGHBOR.id}
            isConnectable={false}
            positionAbsoluteX={0}
            positionAbsoluteY={0}
            selectable
            selected={false}
            type="workspace-cluster"
            zIndex={0}
          />
        </GraphNetworkSceneContext>
      </GraphSceneContext>
    </ReactFlowProvider>,
  );
}

describe("GraphClusterNode neighbour card", () => {
  it.each([
    { kind: "group", label: { kind: "group", name: GROUP_NAME }, title: GROUP_NAME },
    {
      kind: "ungrouped",
      label: { kind: "ungrouped" },
      title: messages.relationships.workspace.cluster.ungrouped,
    },
  ] as const)(
    "names the $kind neighbour card after the linked pairs it shows",
    ({ label, title }) => {
      renderNeighborCard(label);

      const card = screen.getByRole("button", { name: (name) => name.includes(title) });
      expect(
        within(card).getByText((_, element) => element?.textContent === LINKED_PAIRS),
      ).toBeInTheDocument();
      expect(card).toHaveAccessibleName(expect.stringContaining(LINKED_PAIRS));
    },
  );
});
