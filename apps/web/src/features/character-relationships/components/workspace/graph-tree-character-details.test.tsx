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

const translateReverse = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.reverseTypes",
});

const typeNames = messages.relationships.types;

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

const SISTER_WIFE = makeRelationshipGraphNode({
  gender: "female",
  id: "sister-wife-visenya",
  name: "Visenya Targaryen",
});

const HALF_BROTHER = makeRelationshipGraphNode({
  gender: "male",
  id: "half-brother-aemond",
  name: "Aemond Targaryen",
});

const ORIGINAL = makeRelationshipGraphNode({ id: "original-daenys", name: "Daenys Targaryen" });

const CLONE = makeRelationshipGraphNode({ id: "clone-daella", name: "Daella Targaryen" });

const RELATIVE_NODES = [MOTHER, CHILD, SISTER_WIFE, HALF_BROTHER, ORIGINAL, CLONE];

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

const SISTER_WIFE_RELATIVE: TreeRelative = {
  connectionId: "connection-sister-wife",
  entries: [
    {
      edge: makeRelationshipGraphEdge({
        directionality: "symmetric",
        id: "edge-sister",
        source: NODE.id,
        target: SISTER_WIFE.id,
        type: "sibling_of",
      }),
      group: "siblings",
      kind: "auxiliary",
    },
    {
      edge: makeRelationshipGraphEdge({
        directionality: "symmetric",
        id: "edge-wife",
        source: NODE.id,
        target: SISTER_WIFE.id,
        type: "spouse_of",
      }),
      group: "marriages",
      kind: "auxiliary",
    },
  ],
  otherId: SISTER_WIFE.id,
  rank: 2,
};

const HALF_BROTHER_RELATIVE: TreeRelative = {
  connectionId: "connection-half-brother",
  entries: [
    {
      edge: makeRelationshipGraphEdge({
        directionality: "symmetric",
        id: "edge-half-brother",
        source: NODE.id,
        target: HALF_BROTHER.id,
        type: "half_sibling_of",
      }),
      group: "siblings",
      kind: "auxiliary",
    },
  ],
  otherId: HALF_BROTHER.id,
  rank: 3,
};

const ORIGINAL_RELATIVE: TreeRelative = {
  connectionId: "connection-original",
  entries: [
    {
      edge: makeRelationshipGraphEdge({
        category: "supernatural",
        id: "edge-original",
        source: NODE.id,
        target: ORIGINAL.id,
        type: "clone_of",
      }),
      group: "distant",
      kind: "auxiliary",
    },
  ],
  otherId: ORIGINAL.id,
  rank: 4,
};

const CLONE_RELATIVE: TreeRelative = {
  connectionId: "connection-clone",
  entries: [
    {
      edge: makeRelationshipGraphEdge({
        category: "supernatural",
        id: "edge-clone",
        source: CLONE.id,
        target: NODE.id,
        type: "clone_of",
      }),
      group: "distant",
      kind: "auxiliary",
    },
  ],
  otherId: CLONE.id,
  rank: 5,
};

function renderDetails(relatives: readonly TreeRelative[]) {
  return renderWithProviders(
    <GraphTreeCharacterDetails
      anchorName={null}
      generation={0}
      isRoot
      node={NODE}
      nodeOf={(id) => RELATIVE_NODES.find((candidate) => candidate.id === id)}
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

  it("shows the sister and wife roles of one relative as separate chips", () => {
    renderDetails([SISTER_WIFE_RELATIVE]);

    const row = screen.getByRole("button", { name: new RegExp(SISTER_WIFE.displayName) });
    expect(within(row).getByText("Сестра")).toBeInTheDocument();
    expect(within(row).getByText("Дружина")).toBeInTheDocument();
    expect(within(row).queryByText("Сестра · Дружина")).not.toBeInTheDocument();
  });

  it("names a relative with two roles by both roles in the row label", () => {
    renderDetails([SISTER_WIFE_RELATIVE]);

    expect(
      screen.getByRole("button", {
        name: translatePanel("openRelative", {
          label: "Сестра, Дружина",
          name: SISTER_WIFE.displayName,
        }),
      }),
    ).toBeInTheDocument();
  });

  it("keeps the shared parent hint on a second line for a half sibling relative", () => {
    renderDetails([HALF_BROTHER_RELATIVE]);

    const row = screen.getByRole("button", { name: new RegExp(HALF_BROTHER.displayName) });
    expect(within(row).getByText("Брат")).toBeInTheDocument();
    expect(within(row).getByText("Один спільний із батьків")).toBeInTheDocument();
  });

  it("names the original of the selected clone by the reverse role of the clone type", () => {
    renderDetails([ORIGINAL_RELATIVE]);

    const row = screen.getByRole("button", {
      name: translatePanel("openRelative", {
        label: translateReverse("clone_of"),
        name: ORIGINAL.displayName,
      }),
    });
    expect(within(row).getByText(translateReverse("clone_of"))).toBeInTheDocument();
  });

  it("names the clone of the selected original by the clone type", () => {
    renderDetails([CLONE_RELATIVE]);

    const row = screen.getByRole("button", {
      name: translatePanel("openRelative", { label: typeNames.clone_of, name: CLONE.displayName }),
    });
    expect(within(row).getByText(typeNames.clone_of)).toBeInTheDocument();
  });
});
