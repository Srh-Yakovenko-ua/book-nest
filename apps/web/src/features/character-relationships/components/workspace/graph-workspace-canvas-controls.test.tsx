import type { Nullable } from "@app/shared";

import { ReactFlowProvider } from "@xyflow/react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { GraphNetworkCanvasScene } from "./graph-network-scene-context";
import type { GraphPersonSceneValue } from "./graph-person-scene-context";
import type { GraphSceneValue } from "./graph-scene-context";
import type { GraphPersonControlsPosition } from "./use-graph-person-camera";

import { makeRelationshipGraph } from "../../model/relationships.fixtures";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import { GraphNetworkSceneContext } from "./graph-network-scene-context";
import { GraphPersonSceneContext } from "./graph-person-scene-context";
import { GraphSceneContext } from "./graph-scene-context";
import { GraphWorkspaceCanvasControls } from "./graph-workspace-canvas-controls";
import { GRAPH_PERSON_CONTROLS_COVER } from "./use-graph-person-camera";

const copy = messages.relationships.workspace;

const PANES = {
  cramped: { height: 350, width: 800 },
  medium: { height: 465, width: 800 },
  narrow: { height: 300, width: 360 },
  short: { height: 400, width: 800 },
  tall: { height: 900, width: 1200 },
} as const;

type Pane = (typeof PANES)[keyof typeof PANES];

const ROOT_ID = "f0f0f0f0-0000-4000-8000-000000000000";

function makeNetworkScene(onResetMap: Nullable<() => void>): GraphNetworkCanvasScene {
  return {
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
}

function makePersonScene(onResetMap: Nullable<() => void>): GraphPersonSceneValue {
  return {
    camera: { onChange: vi.fn(), readCarried: () => null },
    cover: GRAPH_PERSON_CONTROLS_COVER["top-right"],
    emphasis: null,
    labelPairIds: new Set(),
    miniMap: null,
    onFocusChange: vi.fn(),
    onResetMap,
    rootId: ROOT_ID,
    semantics: new Map(),
    strokes: new Map(),
  };
}

async function openCanvasMenu() {
  await userEvent.click(screen.getByRole("button", { name: copy.canvas.more }));
  await screen.findByRole("menu");
}

function renderControls({
  onResetMap,
  pane,
  position = "top-right",
  scene = "network",
}: {
  onResetMap: Nullable<() => void>;
  pane: Pane;
  position?: GraphPersonControlsPosition;
  scene?: "network" | "person";
}) {
  const controls = (
    <GraphWorkspaceCanvasControls
      immersive={false}
      layout={null}
      onToggleImmersive={vi.fn()}
      position={position}
      rootId={scene === "person" ? ROOT_ID : null}
      sceneKey={`${scene}:overview`}
      viewport={null}
    />
  );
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
        {scene === "network" ? (
          <GraphNetworkSceneContext value={makeNetworkScene(onResetMap)}>
            {controls}
          </GraphNetworkSceneContext>
        ) : (
          <GraphPersonSceneContext value={makePersonScene(onResetMap)}>
            {controls}
          </GraphPersonSceneContext>
        )}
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

describe("GraphWorkspaceCanvasControls on the person map", () => {
  it("resets the map from its own control", async () => {
    const onResetMap = vi.fn();
    renderControls({ onResetMap, pane: PANES.tall, scene: "person" });

    await userEvent.click(screen.getByRole("button", { name: copy.network.controls.resetMap }));

    expect(onResetMap).toHaveBeenCalledOnce();
  });

  it("shows no reset map control when there is nothing to reset", () => {
    renderControls({ onResetMap: null, pane: PANES.tall, scene: "person" });

    expect(
      screen.queryByRole("button", { name: copy.network.controls.resetMap }),
    ).not.toBeInTheDocument();
  });

  it("moves reset map into the canvas menu of a canvas too short to hold it", async () => {
    const onResetMap = vi.fn();
    renderControls({ onResetMap, pane: PANES.short, scene: "person" });

    expect(
      screen.queryByRole("button", { name: copy.network.controls.resetMap }),
    ).not.toBeInTheDocument();
    await openCanvasMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: copy.network.controls.resetMap }));

    expect(onResetMap).toHaveBeenCalledOnce();
  });

  it("keeps reset map as its own control on a canvas tall enough to hold it", () => {
    renderControls({ onResetMap: vi.fn(), pane: PANES.medium, scene: "person" });

    expect(screen.queryByRole("button", { name: copy.canvas.more })).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.network.controls.resetMap }),
    ).toBeInTheDocument();
  });

  it("folds the controls into the canvas menu on a cramped canvas with nothing to reset", () => {
    renderControls({ onResetMap: null, pane: PANES.cramped, scene: "person" });

    expect(screen.getByRole("button", { name: copy.canvas.more })).toBeInTheDocument();
  });

  it("keeps the controls unfolded on a short canvas with nothing to reset", () => {
    renderControls({ onResetMap: null, pane: PANES.short, scene: "person" });

    expect(screen.queryByRole("button", { name: copy.canvas.more })).not.toBeInTheDocument();
  });

  it("never folds the horizontal controls, even on a small canvas", () => {
    renderControls({
      onResetMap: vi.fn(),
      pane: PANES.narrow,
      position: "bottom-center",
      scene: "person",
    });

    expect(screen.queryByRole("button", { name: copy.canvas.more })).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: copy.network.controls.resetMap }),
    ).toBeInTheDocument();
  });
});
