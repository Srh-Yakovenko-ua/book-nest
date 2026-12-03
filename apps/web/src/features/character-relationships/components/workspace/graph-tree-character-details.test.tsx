import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, within } from "@/test-utils";

import type { TreeRelative } from "../../model/workspace/graph-tree-relatives";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { GraphTreeCharacterDetails } from "./graph-tree-character-details";

const translatePanel = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.tree.panel",
});

const NODE = makeRelationshipGraphNode({ id: "node-rhaenyra", name: "Rhaenyra Targaryen" });

const MOTHER = makeRelationshipGraphNode({
  gender: "female",
  id: "mother-aemma",
  name: "Aemma Arryn",
});

const CHILD = makeRelationshipGraphNode({
  gender: "unknown",
  id: "child-aegon",
  name: "Aegon III",
});

const MOTHER_RELATIVE: TreeRelative = {
  connectionId: "connection-mother",
  entries: [
    {
      childId: NODE.id,
      edge: makeRelationshipGraphEdge({
        id: "edge-mother",
        source: MOTHER.id,
        target: NODE.id,
        type: "biological_parent_of",
      }),
      kind: "lineage",
      lineageKind: "biological",
      parentId: MOTHER.id,
    },
  ],
  otherId: MOTHER.id,
  rank: 0,
};

const CHILD_RELATIVE: TreeRelative = {
  connectionId: "connection-child",
  entries: [
    {
      childId: CHILD.id,
      edge: makeRelationshipGraphEdge({
        id: "edge-child",
        source: NODE.id,
        target: CHILD.id,
        type: "biological_parent_of",
      }),
      kind: "lineage",
      lineageKind: "biological",
      parentId: NODE.id,
    },
  ],
  otherId: CHILD.id,
  rank: 1,
};

function renderDetails(relatives: readonly TreeRelative[]) {
  return renderWithProviders(
    <GraphTreeCharacterDetails
      anchorName={null}
      generation={0}
      isRoot
      node={NODE}
      nodeOf={(id) => [MOTHER, CHILD].find((candidate) => candidate.id === id)}
      onOpenConnection={vi.fn()}
      relatives={relatives}
      treeCharacters={3}
    />,
  );
}

describe("GraphTreeCharacterDetails", () => {
  it("names a female parent among the relatives as mother", () => {
    renderDetails([MOTHER_RELATIVE]);

    const row = screen.getByRole("button", {
      name: translatePanel("openRelative", { label: "Мати", name: MOTHER.displayName }),
    });
    expect(within(row).getByText("Мати")).toBeInTheDocument();
  });

  it("names a child of unknown gender among the relatives with the neutral child role", () => {
    renderDetails([CHILD_RELATIVE]);

    const row = screen.getByRole("button", {
      name: translatePanel("openRelative", { label: "Дитина", name: CHILD.displayName }),
    });
    expect(within(row).getByText("Дитина")).toBeInTheDocument();
  });
});
