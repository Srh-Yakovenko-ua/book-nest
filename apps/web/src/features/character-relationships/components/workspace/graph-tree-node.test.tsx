import { ReactFlowProvider } from "@xyflow/react";
import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import type { GraphSceneValue } from "./graph-scene-context";
import type { GraphTreeCanvasScene } from "./graph-tree-scene-context";

import { makeRelationshipGraphNode } from "../../model/relationships.fixtures";
import { GraphSceneContext } from "./graph-scene-context";
import { GraphTreeNode } from "./graph-tree-node";
import { GraphTreeSceneContext } from "./graph-tree-scene-context";
import { GRAPH_PERSON_CONTROLS_COVER } from "./use-graph-person-camera";

const nodeCopy = messages.relationships.workspace.tree.node;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.tree.node",
});

const ROOT_ID = "f0f0f0f0-0000-4000-8000-000000000000";

const RELATIVE = { id: "f1f1f1f1-0000-4000-8000-000000000001", name: "Jon Snow" } as const;

function renderRelativeCard({ hasGeneration }: { hasGeneration: boolean }) {
  const sceneValue: GraphSceneValue = {
    characters: new Map([
      [
        RELATIVE.id,
        {
          branchSize: 0,
          canCollapse: false,
          canExpand: false,
          hop: 1,
          isRoot: false,
          node: makeRelationshipGraphNode(RELATIVE),
        },
      ],
    ]),
    clusters: new Map(),
    connections: new Map(),
    onAggregateOpen: vi.fn(),
    onBranchToggle: vi.fn(),
    onCharacterOpen: vi.fn(),
    onClusterOpen: vi.fn(),
    onConnectionOpen: vi.fn(),
    selection: null,
  };
  const treeScene: GraphTreeCanvasScene = {
    arcPairIds: new Set(),
    branch: { emphasis: null, focusRequest: null, onHoverConnection: vi.fn() },
    cover: GRAPH_PERSON_CONTROLS_COVER["bottom-center"],
    focusIds: new Set([ROOT_ID]),
    genealogy: null,
    generationById: new Map(
      hasGeneration
        ? [
            [ROOT_ID, 0],
            [RELATIVE.id, 1],
          ]
        : [[ROOT_ID, 0]],
    ),
    miniMap: null,
    pairs: new Map(),
    rootId: ROOT_ID,
    rows: [],
    sideIds: new Set(hasGeneration ? [] : [RELATIVE.id]),
  };
  renderWithProviders(
    <ReactFlowProvider>
      <GraphSceneContext value={sceneValue}>
        <GraphTreeSceneContext value={treeScene}>
          <GraphTreeNode
            data={{}}
            deletable={false}
            draggable={false}
            dragging={false}
            id={RELATIVE.id}
            isConnectable={false}
            positionAbsoluteX={0}
            positionAbsoluteY={0}
            selectable
            selected={false}
            type="workspace-tree"
            zIndex={0}
          />
        </GraphTreeSceneContext>
      </GraphSceneContext>
    </ReactFlowProvider>,
  );
}

describe("GraphTreeNode", () => {
  it("names the card of a character with no generation as one whose generation is undefined", () => {
    renderRelativeCard({ hasGeneration: false });

    expect(
      screen.getByRole("button", { name: translate("openSide", { name: RELATIVE.name }) }),
    ).toBeInTheDocument();
  });

  it("badges the card of a character with no generation as undefined generation", () => {
    renderRelativeCard({ hasGeneration: false });

    const card = screen.getByRole("button", {
      name: translate("openSide", { name: RELATIVE.name }),
    });
    expect(within(card).getByText(nodeCopy.side)).toBeInTheDocument();
  });

  it("leaves the undefined generation badge off the card of a character placed in a generation", () => {
    renderRelativeCard({ hasGeneration: true });

    const card = screen.getByRole("button", { name: translate("open", { name: RELATIVE.name }) });
    expect(within(card).queryByText(nodeCopy.side)).not.toBeInTheDocument();
  });

  it("points the card at the canvas description of node keyboard controls", () => {
    renderRelativeCard({ hasGeneration: true });

    expect(
      screen.getByRole("button", { name: translate("open", { name: RELATIVE.name }) }),
    ).toHaveAttribute("aria-describedby", "react-flow__node-desc-1");
  });
});
