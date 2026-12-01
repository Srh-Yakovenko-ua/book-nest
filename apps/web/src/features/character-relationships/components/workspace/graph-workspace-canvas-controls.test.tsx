import type { Nullable } from "@app/shared";

import { ReactFlowProvider } from "@xyflow/react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { GraphNetworkCanvasScene } from "./graph-network-scene-context";
import type { GraphSceneValue } from "./graph-scene-context";

import { makeRelationshipGraph } from "../../model/relationships.fixtures";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import { GraphNetworkSceneContext } from "./graph-network-scene-context";
import { GraphSceneContext } from "./graph-scene-context";
import { GraphWorkspaceCanvasControls } from "./graph-workspace-canvas-controls";
import { GRAPH_PERSON_CONTROLS_COVER } from "./use-graph-person-camera";

const copy = messages.relationships.workspace;

const PANES = {
  short: { height: 400, width: 800 },
  tall: { height: 900, width: 1200 },
} as const;

type Pane = (typeof PANES)[keyof typeof PANES];

async function openCanvasMenu() {
  await userEvent.click(screen.getByRole("button", { name: copy.canvas.more }));
  await screen.findByRole("menu");
}

function renderControls({ onResetMap, pane }: { onResetMap: Nullable<() => void>; pane: Pane }) {
  const scene: GraphNetworkCanvasScene = {
    aggregates: new Map(),
    cover: GRAPH_PERSON_CONTROLS_COVER["top-right"],
    emphasis: null,
    focusRequest: null,
    index: buildNetworkIndex({ graph: makeRelationshipGraph(), grouping: "group" }),
    miniMap: null,
    onCameraChange: vi.fn(),
    onFocusSelected: null,
    onResetMap,
  };
  const sceneValue: GraphSceneValue = {
    characters: new Map(),
    clusters: new Map(),
    connections: new Map(),
    onAggregateOpen: vi.fn(),
    onBranchToggle: vi.fn(),
    onCharacterOpen: vi.fn(),
    onClusterOpen: vi.fn(),
    onConnectionOpen: vi.fn(),
    selection: null,
  };
  renderWithProviders(
    <ReactFlowProvider initialHeight={pane.height} initialWidth={pane.width}>
      <GraphSceneContext value={sceneValue}>
        <GraphNetworkSceneContext value={scene}>
          <GraphWorkspaceCanvasControls
            immersive={false}
            layout={null}
            onToggleImmersive={vi.fn()}
            position="top-right"
            rootId={null}
            sceneKey="network:overview"
            viewport={null}
          />
        </GraphNetworkSceneContext>
      </GraphSceneContext>
    </ReactFlowProvider>,
  );
}

describe("GraphWorkspaceCanvasControls on the network", () => {
  it("resets the map from the canvas menu of a short canvas", async () => {
    const onResetMap = vi.fn();
    renderControls({ onResetMap, pane: PANES.short });

    await openCanvasMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: copy.network.controls.resetMap }));

    expect(onResetMap).toHaveBeenCalledOnce();
  });

  it("leaves reset map out of the canvas menu when there is nothing to reset", async () => {
    renderControls({ onResetMap: null, pane: PANES.short });

    await openCanvasMenu();

    expect(
      screen.queryByRole("menuitem", { name: copy.network.controls.resetMap }),
    ).not.toBeInTheDocument();
  });

  it("resets the map from its own control on a tall canvas", async () => {
    const onResetMap = vi.fn();
    renderControls({ onResetMap, pane: PANES.tall });

    await userEvent.click(screen.getByRole("button", { name: copy.network.controls.resetMap }));

    expect(onResetMap).toHaveBeenCalledOnce();
  });

  it("shows no reset map control on a tall canvas when there is nothing to reset", () => {
    renderControls({ onResetMap: null, pane: PANES.tall });

    expect(
      screen.queryByRole("button", { name: copy.network.controls.resetMap }),
    ).not.toBeInTheDocument();
  });
});
