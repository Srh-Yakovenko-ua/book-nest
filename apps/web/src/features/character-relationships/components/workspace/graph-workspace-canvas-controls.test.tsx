import type { CharacterGraphViewport, Nullable } from "@app/shared";
import type { Node as FlowNode } from "@xyflow/react";

import { ReactFlowProvider } from "@xyflow/react";
import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type {
  GraphPresentationCharacter,
  GraphPresentationCluster,
} from "../../model/workspace/graph-workspace-presentation";
import type { GraphNetworkConnectionsList } from "./graph-connections-list";
import type { GraphNetworkCanvasScene } from "./graph-network-scene-context";
import type { GraphPersonMiniMapState, GraphPersonSceneValue } from "./graph-person-scene-context";
import type { GraphSceneValue } from "./graph-scene-context";
import type { GraphTreeCanvasScene } from "./graph-tree-scene-context";
import type { GraphWorkspaceCanvasLayout } from "./graph-workspace-canvas-controls";
import type { GraphPersonControlsPosition } from "./use-graph-person-camera";

import {
  makeRelationshipGraph,
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { toGraphConnectionId } from "../../model/workspace/graph-connections";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import { createGraphPersonLabels } from "../../model/workspace/graph-person-labels";
import { GraphNetworkSceneContext } from "./graph-network-scene-context";
import { GraphPersonSceneContext } from "./graph-person-scene-context";
import { GraphSceneContext } from "./graph-scene-context";
import { GraphTreeSceneContext } from "./graph-tree-scene-context";
import { GraphWorkspaceCanvasControls } from "./graph-workspace-canvas-controls";
import { GRAPH_PERSON_CONTROLS_COVER } from "./use-graph-person-camera";

const copy = messages.relationships.workspace;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const PANES = {
  cramped: { height: 260, width: 800 },
  fullRail: { height: 469, width: 800 },
  low: { height: 341, width: 800 },
  medium: { height: 465, width: 800 },
  person: { height: 365, width: 800 },
  phone: { height: 300, width: 341 },
  phoneRail: { height: 300, width: 358 },
  phoneTight: { height: 300, width: 300 },
  phoneWide: { height: 300, width: 412 },
  short: { height: 300, width: 800 },
  tall: { height: 900, width: 1200 },
} as const;

type Pane = (typeof PANES)[keyof typeof PANES];

const ROOT_ID = "f0f0f0f0-0000-4000-8000-000000000000";

const ZOOM_READOUT = {
  label: translate("canvas.zoomLevel", { percent: "100%" }),
  percent: "100%",
} as const;

const NETWORK_GROUPS = {
  mages: { id: "cluster:group:mages", key: "mages", name: "Чародійки" },
  wolves: { id: "cluster:group:wolves", key: "wolves", name: "Відьмаки" },
} as const;

const CONNECTIONS_LIST = {
  rows: {
    aggregate: {
      id: "aggregate:cluster:group:mages:cluster:group:wolves",
      name: translate("network.list.aggregate", {
        pairs: 2,
        relations: 3,
        source: NETWORK_GROUPS.wolves.name,
        target: NETWORK_GROUPS.mages.name,
      }),
    },
    connection: {
      id: toGraphConnectionId(RELATIONSHIP_FIXTURE.geralt.id, RELATIONSHIP_FIXTURE.ciri.id),
      name: translate("network.list.pair", {
        relations: 1,
        source: RELATIONSHIP_FIXTURE.geralt.name,
        target: RELATIONSHIP_FIXTURE.ciri.name,
      }),
    },
  },
  title: translate("list.title", { count: 2 }),
} as const;

const NETWORK_CAMERA = {
  cards: [
    {
      data: {},
      id: NETWORK_GROUPS.wolves.id,
      measured: { height: 96, width: 220 },
      position: { x: 0, y: 0 },
    },
    {
      data: {},
      id: NETWORK_GROUPS.mages.id,
      measured: { height: 96, width: 220 },
      position: { x: 3000, y: 3000 },
    },
  ] satisfies FlowNode[],
  stored: {
    offscreen: { x: -6000, y: -6000, zoom: 1 },
    onscreen: { x: 40, y: 40, zoom: 1 },
  } satisfies Record<string, CharacterGraphViewport>,
};

const NETWORK_STATUS = { id: "graph-network-status", text: translate("states.loading") } as const;

type ControlsSetup = {
  connectionsList?: Nullable<GraphNetworkConnectionsList>;
  layout?: Nullable<GraphWorkspaceCanvasLayout>;
  miniMap?: Nullable<GraphPersonMiniMapState>;
  nodes?: FlowNode[];
  onCameraChange?: GraphNetworkCanvasScene["onCameraChange"];
  onResetMap: Nullable<() => void>;
  onResetView?: () => void;
  pane: Pane;
  position?: GraphPersonControlsPosition;
  scene?: "branch" | "genealogy" | "network" | "person";
  viewport?: Nullable<CharacterGraphViewport>;
};

function makeConnectionsList(): GraphNetworkConnectionsList {
  return {
    aggregates: [
      {
        connectionIds: [],
        edgeCount: 3,
        id: CONNECTIONS_LIST.rows.aggregate.id,
        pairCount: 2,
        sourceId: NETWORK_GROUPS.wolves.id,
        targetId: NETWORK_GROUPS.mages.id,
      },
    ],
    characters: new Map(
      [RELATIONSHIP_FIXTURE.geralt, RELATIONSHIP_FIXTURE.ciri].map(
        (character): [string, GraphPresentationCharacter] => [
          character.id,
          {
            branchSize: 1,
            canCollapse: false,
            canExpand: false,
            hop: null,
            isRoot: false,
            node: makeRelationshipGraphNode(character),
          },
        ],
      ),
    ),
    clusters: new Map(
      Object.values(NETWORK_GROUPS).map((group): [string, GraphPresentationCluster] => [
        group.id,
        {
          bucket: {
            id: group.id,
            key: group.key,
            label: { kind: "group", name: group.name },
            memberIds: [],
          },
          focusPairCount: null,
          role: "overview",
          summary: {
            externalPairCount: 2,
            internalPairCount: 0,
            isLinkedToUngrouped: false,
            linkedGroupCount: 1,
          },
        },
      ]),
    ),
    connections: [
      {
        direction: { kind: "symmetric" },
        edgeIds: [RELATIONSHIP_FIXTURE.relationshipId],
        hasMaskedSemantics: false,
        id: CONNECTIONS_LIST.rows.connection.id,
        sourceId: RELATIONSHIP_FIXTURE.geralt.id,
        targetId: RELATIONSHIP_FIXTURE.ciri.id,
      },
    ],
    onAggregateOpen: vi.fn(),
    onConnectionOpen: vi.fn(),
  };
}

function makeNetworkScene({
  connectionsList,
  onCameraChange,
  onResetMap,
}: {
  connectionsList: Nullable<GraphNetworkConnectionsList>;
  onCameraChange: GraphNetworkCanvasScene["onCameraChange"];
  onResetMap: Nullable<() => void>;
}): GraphNetworkCanvasScene {
  return {
    aggregates: new Map(),
    badgeSpots: new Map(),
    connectionsList,
    cover: GRAPH_PERSON_CONTROLS_COVER["top-right"],
    emphasis: null,
    focusRequest: null,
    focusZone: null,
    index: buildNetworkIndex({ graph: makeRelationshipGraph() }),
    miniMap: null,
    onCameraChange,
    onFocusSelected: null,
    onHoverChange: vi.fn(),
    onPaneSizeChange: vi.fn(),
    onResetMap,
    selectedEdgeIds: new Set(),
    statusId: NETWORK_STATUS.id,
  };
}

function makePersonScene({
  miniMap,
  onResetMap,
  onResetView,
}: {
  miniMap: Nullable<GraphPersonMiniMapState>;
  onResetMap: Nullable<() => void>;
  onResetView: () => void;
}): GraphPersonSceneValue {
  return {
    camera: { onChange: vi.fn(), readCarried: () => null },
    cover: GRAPH_PERSON_CONTROLS_COVER["top-right"],
    emphasis: null,
    labelPairIds: new Set(),
    labels: createGraphPersonLabels(() => []),
    miniMap,
    onFocusChange: vi.fn(),
    onResetMap,
    onResetView,
    rootId: ROOT_ID,
    semantics: new Map(),
    strokes: new Map(),
  };
}

function makeTreeScene(scope: "branch" | "genealogy"): GraphTreeCanvasScene {
  return {
    arcPairIds: new Set(),
    branch:
      scope === "branch"
        ? { emphasis: null, focusRequest: null, onHoverConnection: vi.fn() }
        : null,
    cover: GRAPH_PERSON_CONTROLS_COVER["bottom-center"],
    focusIds: new Set([ROOT_ID]),
    genealogy:
      scope === "genealogy"
        ? {
            activeBranch: null,
            collapsedIds: new Set(),
            focusRequest: null,
            frames: [],
            hiddenDescendantsById: new Map(),
            highlightIds: null,
            houseById: new Map(),
            landmarks: [],
            onExpand: vi.fn(),
            onFrameBranch: vi.fn(),
            toggledId: null,
          }
        : null,
    generationById: new Map([[ROOT_ID, 0]]),
    miniMap: null,
    pairs: new Map(),
    rootId: ROOT_ID,
    rows: [],
    sideIds: new Set(),
  };
}

async function openCanvasMenu() {
  await userEvent.click(screen.getByRole("button", { name: copy.canvas.more }));
  await screen.findByRole("menu");
}

function renderControls(setup: ControlsSetup) {
  const view = renderWithProviders(toControlsTree(setup));
  return { rerender: (next: ControlsSetup) => view.rerender(toControlsTree(next)) };
}

function toControlsTree({
  connectionsList = null,
  layout = null,
  miniMap = null,
  nodes = [],
  onCameraChange = vi.fn(),
  onResetMap,
  onResetView = vi.fn(),
  pane,
  position = "top-right",
  scene = "network",
  viewport = null,
}: ControlsSetup) {
  const controls = (
    <GraphWorkspaceCanvasControls
      immersive={false}
      layout={layout}
      onToggleImmersive={vi.fn()}
      position={position}
      rootId={scene === "network" ? null : ROOT_ID}
      sceneKey={`${scene}:overview`}
      viewport={viewport}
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
  const treeScene = scene === "branch" || scene === "genealogy" ? makeTreeScene(scene) : null;
  const personScene =
    scene === "person" ? makePersonScene({ miniMap, onResetMap, onResetView }) : null;
  const networkScene =
    scene === "network" ? makeNetworkScene({ connectionsList, onCameraChange, onResetMap }) : null;
  return (
    <ReactFlowProvider initialHeight={pane.height} initialNodes={nodes} initialWidth={pane.width}>
      <GraphSceneContext value={sceneValue}>
        <GraphTreeSceneContext value={treeScene}>
          <GraphPersonSceneContext value={personScene}>
            <GraphNetworkSceneContext value={networkScene}>
              <p id={NETWORK_STATUS.id} tabIndex={-1}>
                {NETWORK_STATUS.text}
              </p>
              {controls}
            </GraphNetworkSceneContext>
          </GraphPersonSceneContext>
        </GraphTreeSceneContext>
      </GraphSceneContext>
    </ReactFlowProvider>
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

  it("leaves the zoom readout off the network rail", () => {
    renderControls({ onResetMap: null, pane: PANES.tall });

    expect(screen.queryByText(ZOOM_READOUT.label)).not.toBeInTheDocument();
  });
});

describe("GraphWorkspaceCanvasControls connections list on the network", () => {
  async function openListFromCanvasMenu() {
    await openCanvasMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: copy.network.controls.openList }));
    return screen.findByRole("dialog", { name: CONNECTIONS_LIST.title });
  }

  it("opens the connections list from its own control on a tall canvas", async () => {
    renderControls({ connectionsList: makeConnectionsList(), onResetMap: null, pane: PANES.tall });

    await userEvent.click(screen.getByRole("button", { name: copy.network.controls.openList }));

    expect(await screen.findByRole("dialog", { name: CONNECTIONS_LIST.title })).toBeInTheDocument();
  });

  it("returns the focus to its own control when Escape closes the connections list", async () => {
    renderControls({ connectionsList: makeConnectionsList(), onResetMap: null, pane: PANES.tall });
    const listControl = screen.getByRole("button", { name: copy.network.controls.openList });

    await userEvent.click(listControl);
    await screen.findByRole("dialog", { name: CONNECTIONS_LIST.title });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(listControl).toHaveFocus());
  });

  it("moves the connections list into the canvas menu of a short canvas", async () => {
    renderControls({ connectionsList: makeConnectionsList(), onResetMap: null, pane: PANES.short });

    expect(
      screen.queryByRole("button", { name: copy.network.controls.openList }),
    ).not.toBeInTheDocument();
    await openCanvasMenu();
    expect(
      screen.getByRole("menuitem", { name: copy.network.controls.openList }),
    ).toBeInTheDocument();
  });

  it("opens the group link chosen in the connections list", async () => {
    const list = makeConnectionsList();
    renderControls({ connectionsList: list, onResetMap: null, pane: PANES.short });

    const dialog = await openListFromCanvasMenu();
    await userEvent.click(
      within(dialog).getByRole("button", { name: CONNECTIONS_LIST.rows.aggregate.name }),
    );

    await waitFor(() => expect(list.onAggregateOpen).toHaveBeenCalled());
    expect(list.onAggregateOpen).toHaveBeenCalledExactlyOnceWith(
      CONNECTIONS_LIST.rows.aggregate.id,
    );
    expect(list.onConnectionOpen).not.toHaveBeenCalled();
  });

  it("opens the character pair chosen in the connections list", async () => {
    const list = makeConnectionsList();
    renderControls({ connectionsList: list, onResetMap: null, pane: PANES.short });

    const dialog = await openListFromCanvasMenu();
    await userEvent.click(
      within(dialog).getByRole("button", { name: CONNECTIONS_LIST.rows.connection.name }),
    );

    await waitFor(() => expect(list.onConnectionOpen).toHaveBeenCalled());
    expect(list.onConnectionOpen).toHaveBeenCalledExactlyOnceWith(
      CONNECTIONS_LIST.rows.connection.id,
    );
    expect(list.onAggregateOpen).not.toHaveBeenCalled();
  });

  it("closes the connections list and returns the focus to the canvas menu once a row is chosen", async () => {
    renderControls({ connectionsList: makeConnectionsList(), onResetMap: null, pane: PANES.short });
    const menuTrigger = screen.getByRole("button", { name: copy.canvas.more });

    const dialog = await openListFromCanvasMenu();
    await userEvent.click(
      within(dialog).getByRole("button", { name: CONNECTIONS_LIST.rows.connection.name }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(menuTrigger).toHaveFocus());
  });

  it("moves the focus to the map status once the open connections list loses its connections on a tall canvas", async () => {
    const setup = { connectionsList: makeConnectionsList(), onResetMap: null, pane: PANES.tall };
    const view = renderControls(setup);
    await userEvent.click(screen.getByRole("button", { name: copy.network.controls.openList }));
    await screen.findByRole("dialog", { name: CONNECTIONS_LIST.title });

    view.rerender({ ...setup, connectionsList: null });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByText(NETWORK_STATUS.text)).toHaveFocus());
  });

  it("keeps the connections list closed once the connections it lost come back", async () => {
    const setup = { connectionsList: makeConnectionsList(), onResetMap: null, pane: PANES.tall };
    const view = renderControls(setup);
    await userEvent.click(screen.getByRole("button", { name: copy.network.controls.openList }));
    await screen.findByRole("dialog", { name: CONNECTIONS_LIST.title });
    view.rerender({ ...setup, connectionsList: null });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    view.rerender(setup);

    expect(
      screen.getByRole("button", { name: copy.network.controls.openList }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("returns the focus to the canvas menu once the open connections list loses its connections on a short canvas", async () => {
    const setup = { connectionsList: makeConnectionsList(), onResetMap: null, pane: PANES.short };
    const view = renderControls(setup);
    const menuTrigger = screen.getByRole("button", { name: copy.canvas.more });
    await openListFromCanvasMenu();

    view.rerender({ ...setup, connectionsList: null });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(menuTrigger).toHaveFocus());
  });

  it("shows no connections list control on a tall canvas without connections", () => {
    renderControls({ connectionsList: null, onResetMap: null, pane: PANES.tall });

    expect(
      screen.queryByRole("button", { name: copy.network.controls.openList }),
    ).not.toBeInTheDocument();
  });

  it("leaves the connections list out of the canvas menu of a short canvas without connections", async () => {
    renderControls({ connectionsList: null, onResetMap: null, pane: PANES.short });

    await openCanvasMenu();

    expect(
      screen.queryByRole("menuitem", { name: copy.network.controls.openList }),
    ).not.toBeInTheDocument();
  });

  it.each(["branch", "genealogy", "person"] as const)(
    "leaves the connections list off the %s rail",
    (scene) => {
      renderControls({ onResetMap: null, pane: PANES.tall, scene });

      expect(
        screen.queryByRole("button", { name: copy.network.controls.openList }),
      ).not.toBeInTheDocument();
    },
  );
});

describe("GraphWorkspaceCanvasControls stored camera on the network", () => {
  it("keeps a stored camera that shows one of the groups", () => {
    const onCameraChange = vi.fn();
    renderControls({
      nodes: NETWORK_CAMERA.cards,
      onCameraChange,
      onResetMap: null,
      pane: PANES.tall,
      viewport: NETWORK_CAMERA.stored.onscreen,
    });

    expect(onCameraChange).not.toHaveBeenCalled();
  });

  it("refits a stored camera that shows no group to the first overview camera", () => {
    const firstOverview = vi.fn<GraphNetworkCanvasScene["onCameraChange"]>();
    const restored = vi.fn<GraphNetworkCanvasScene["onCameraChange"]>();
    renderControls({
      nodes: NETWORK_CAMERA.cards,
      onCameraChange: firstOverview,
      onResetMap: null,
      pane: PANES.tall,
    });
    renderControls({
      nodes: NETWORK_CAMERA.cards,
      onCameraChange: restored,
      onResetMap: null,
      pane: PANES.tall,
      viewport: NETWORK_CAMERA.stored.offscreen,
    });

    expect(firstOverview).toHaveBeenCalledOnce();
    expect(restored).toHaveBeenCalledExactlyOnceWith(firstOverview.mock.calls[0]?.[0]);
  });
});

describe("GraphWorkspaceCanvasControls on the person map", () => {
  it("resets the map from its own control", async () => {
    const onResetMap = vi.fn();
    renderControls({ onResetMap, pane: PANES.tall, scene: "person" });

    await userEvent.click(screen.getByRole("button", { name: copy.canvas.resetAll }));

    expect(onResetMap).toHaveBeenCalledOnce();
  });

  it("shows no reset map control when there is nothing to reset", () => {
    renderControls({ onResetMap: null, pane: PANES.tall, scene: "person" });

    expect(screen.queryByRole("button", { name: copy.canvas.resetAll })).not.toBeInTheDocument();
  });

  it("moves reset map into the canvas menu of a canvas too short to hold it", async () => {
    const onResetMap = vi.fn();
    renderControls({ onResetMap, pane: PANES.short, scene: "person" });

    expect(screen.queryByRole("button", { name: copy.canvas.resetAll })).not.toBeInTheDocument();
    await openCanvasMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: copy.canvas.resetAll }));

    expect(onResetMap).toHaveBeenCalledOnce();
  });

  it("offers resetting the map view in the canvas menu apart from the full reset", async () => {
    const onResetMap = vi.fn();
    const onResetView = vi.fn();
    renderControls({ onResetMap, onResetView, pane: PANES.short, scene: "person" });

    await openCanvasMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: copy.canvas.resetView }));

    expect(onResetView).toHaveBeenCalledOnce();
    expect(onResetMap).not.toHaveBeenCalled();
  });

  it("keeps reset map as its own control on a canvas tall enough to hold it", () => {
    renderControls({ onResetMap: vi.fn(), pane: PANES.medium, scene: "person" });

    expect(screen.queryByRole("button", { name: copy.canvas.more })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.canvas.resetAll })).toBeInTheDocument();
  });

  it("folds the controls into the canvas menu on a cramped canvas with nothing to reset", () => {
    renderControls({ onResetMap: null, pane: PANES.cramped, scene: "person" });

    expect(screen.getByRole("button", { name: copy.canvas.more })).toBeInTheDocument();
  });

  it("keeps the controls unfolded on a short canvas with nothing to reset", () => {
    renderControls({ onResetMap: null, pane: PANES.short, scene: "person" });

    expect(screen.queryByRole("button", { name: copy.canvas.more })).not.toBeInTheDocument();
  });

  it("keeps every horizontal control on a phone-wide canvas that fits them", () => {
    renderControls({
      onResetMap: vi.fn(),
      pane: PANES.phoneWide,
      position: "bottom-center",
      scene: "person",
    });

    expect(screen.queryByRole("button", { name: copy.canvas.more })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.canvas.resetAll })).toBeInTheDocument();
  });

  it("folds the resets of a 341 px wide horizontal rail into the canvas menu", () => {
    renderControls({
      onResetMap: vi.fn(),
      pane: PANES.phone,
      position: "bottom-center",
      scene: "person",
    });

    expect(screen.getByRole("button", { name: copy.canvas.more })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.canvas.resetAll })).not.toBeInTheDocument();
  });

  it("keeps every vertical control on a canvas 341 px tall", () => {
    renderControls({ onResetMap: vi.fn(), pane: PANES.low, scene: "person" });

    expect(screen.queryByRole("button", { name: copy.canvas.more })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.canvas.resetView })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.canvas.resetAll })).toBeInTheDocument();
  });

  it("reads the map zoom out between zoom in and zoom out", () => {
    renderControls({ onResetMap: null, pane: PANES.tall, scene: "person" });

    const zoomIn = screen.getByRole("button", { name: copy.canvas.zoomIn });
    const readout = screen.getByText(ZOOM_READOUT.label);
    const zoomOut = screen.getByRole("button", { name: copy.canvas.zoomOut });

    expect(zoomIn.compareDocumentPosition(readout)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(readout.compareDocumentPosition(zoomOut)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("shows the map zoom as a percent on the rail", () => {
    renderControls({ onResetMap: null, pane: PANES.tall, scene: "person" });

    expect(screen.getByText(ZOOM_READOUT.percent)).toBeInTheDocument();
  });
});

describe("GraphWorkspaceCanvasControls on a phone person rail with layout controls", () => {
  function renderPhoneRail(pane: Pane, onResetView: () => void = vi.fn()) {
    renderControls({
      layout: { canSave: true, hasSaved: false, isBusy: false, onReset: vi.fn(), onSave: vi.fn() },
      onResetMap: vi.fn(),
      onResetView,
      pane,
      position: "bottom-center",
      scene: "person",
    });
  }

  function railLabels() {
    return screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"));
  }

  function menuLabels() {
    return screen.getAllByRole("menuitem").map((item) => item.textContent);
  }

  it("keeps zoom, fit, center, fullscreen and the canvas menu on a 341 px rail", () => {
    renderPhoneRail(PANES.phone);

    expect(railLabels()).toEqual([
      copy.canvas.zoomIn,
      copy.canvas.zoomOut,
      copy.canvas.fit,
      copy.canvas.center,
      copy.canvas.enterFullscreen,
      copy.canvas.more,
    ]);
  });

  it("moves save, relayout and both resets into the canvas menu of a 341 px rail", async () => {
    renderPhoneRail(PANES.phone);

    await openCanvasMenu();

    expect(menuLabels()).toEqual([
      copy.canvas.save,
      copy.canvas.relayout,
      copy.canvas.resetView,
      copy.canvas.resetAll,
    ]);
  });

  it("takes the center control off a 300 px rail", () => {
    renderPhoneRail(PANES.phoneTight);

    expect(railLabels()).toEqual([
      copy.canvas.zoomIn,
      copy.canvas.zoomOut,
      copy.canvas.fit,
      copy.canvas.enterFullscreen,
      copy.canvas.more,
    ]);
  });

  it("offers the center control first in the canvas menu of a 300 px rail", async () => {
    renderPhoneRail(PANES.phoneTight);

    await openCanvasMenu();

    expect(menuLabels()).toEqual([
      copy.canvas.center,
      copy.canvas.save,
      copy.canvas.relayout,
      copy.canvas.resetView,
      copy.canvas.resetAll,
    ]);
  });

  it("resets the map view from the canvas menu of a 300 px rail", async () => {
    const onResetView = vi.fn();
    renderPhoneRail(PANES.phoneTight, onResetView);

    await openCanvasMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: copy.canvas.resetView }));

    expect(onResetView).toHaveBeenCalledOnce();
  });

  it("keeps the zoom readout over a 341 px rail", () => {
    renderPhoneRail(PANES.phone);

    expect(screen.getByText(ZOOM_READOUT.label)).toBeInTheDocument();
  });
});

describe("GraphWorkspaceCanvasControls on a person map with layout controls and a mini map", () => {
  const PRIMARY_LABELS = [
    copy.canvas.zoomIn,
    copy.canvas.zoomOut,
    copy.canvas.fit,
    copy.canvas.center,
    copy.canvas.enterFullscreen,
  ];

  const SECONDARY_LABELS = [
    copy.canvas.miniMap.toggle,
    copy.canvas.save,
    copy.canvas.relayout,
    copy.canvas.resetView,
    copy.canvas.resetAll,
  ];

  function renderFullControls(pane: Pane) {
    renderControls({
      layout: { canSave: true, hasSaved: false, isBusy: false, onReset: vi.fn(), onSave: vi.fn() },
      miniMap: { isOpen: false, onToggle: vi.fn() },
      onResetMap: vi.fn(),
      pane,
      scene: "person",
    });
  }

  it.each(SECONDARY_LABELS)("keeps %s on the rail of a tall canvas", (label) => {
    renderFullControls(PANES.tall);

    expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
  });

  it("needs no canvas menu on a tall canvas", () => {
    renderFullControls(PANES.tall);

    expect(screen.queryByRole("button", { name: copy.canvas.more })).not.toBeInTheDocument();
  });

  it("needs no canvas menu on a 469 px canvas that holds the rail with its zoom readout", () => {
    renderFullControls(PANES.fullRail);

    expect(screen.queryByRole("button", { name: copy.canvas.more })).not.toBeInTheDocument();
  });

  it("needs the canvas menu on a 465 px canvas once the zoom readout joins the rail", () => {
    renderFullControls(PANES.medium);

    expect(screen.getByRole("button", { name: copy.canvas.more })).toBeInTheDocument();
  });

  it.each(PRIMARY_LABELS)("keeps %s on the rail of a 365 px canvas", (label) => {
    renderFullControls(PANES.person);

    expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
  });

  it.each(SECONDARY_LABELS)("takes %s off the rail of a 365 px canvas", (label) => {
    renderFullControls(PANES.person);

    expect(screen.queryByRole("button", { name: label })).not.toBeInTheDocument();
  });

  it("moves the mini map, layout and reset actions into the canvas menu of a 365 px canvas", async () => {
    renderFullControls(PANES.person);

    await openCanvasMenu();

    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      copy.canvas.miniMap.show,
      copy.canvas.save,
      copy.canvas.relayout,
      copy.canvas.resetView,
      copy.canvas.resetAll,
    ]);
  });

  it("folds the center control into the canvas menu of a very short canvas", async () => {
    renderFullControls(PANES.cramped);

    expect(screen.queryByRole("button", { name: copy.canvas.center })).not.toBeInTheDocument();
    await openCanvasMenu();

    expect(screen.getByRole("menuitem", { name: copy.canvas.center })).toBeInTheDocument();
  });

  it.each([copy.canvas.resetView, copy.canvas.resetAll])(
    "keeps %s in the canvas menu of a very short canvas",
    async (label) => {
      renderFullControls(PANES.cramped);

      await openCanvasMenu();

      expect(screen.getByRole("menuitem", { name: label })).toBeInTheDocument();
    },
  );
});

describe("GraphWorkspaceCanvasControls on a 358 px tree rail with layout controls", () => {
  function renderTreeRail(scene: "branch" | "genealogy") {
    renderControls({
      layout: { canSave: true, hasSaved: false, isBusy: false, onReset: vi.fn(), onSave: vi.fn() },
      onResetMap: null,
      pane: PANES.phoneRail,
      position: "bottom-center",
      scene,
    });
  }

  it("keeps the center control on the rail of a character branch", () => {
    renderTreeRail("branch");

    expect(screen.getByRole("button", { name: copy.canvas.center })).toBeEnabled();
  });

  it("leaves the center control out of the canvas menu of a character branch", async () => {
    renderTreeRail("branch");

    await openCanvasMenu();

    expect(screen.queryByRole("menuitem", { name: copy.canvas.center })).not.toBeInTheDocument();
  });

  it("takes the focus control off the rail of the whole genealogy", () => {
    renderTreeRail("genealogy");

    expect(
      screen.queryByRole("button", { name: copy.canvas.focusSelected }),
    ).not.toBeInTheDocument();
  });

  it("offers the focus control in the canvas menu of the whole genealogy", async () => {
    renderTreeRail("genealogy");

    await openCanvasMenu();

    expect(screen.getByRole("menuitem", { name: copy.canvas.focusSelected })).toBeInTheDocument();
  });
});
