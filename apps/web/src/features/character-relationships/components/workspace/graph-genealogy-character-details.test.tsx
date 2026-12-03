import type { RelationshipType } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphNeighborGroupId } from "../../model/workspace/graph-neighbor-group-config";
import type { TreeEdgeEntry, TreeOptionKey } from "../../model/workspace/graph-tree-scene";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { toGenealogyRelativeGroups } from "../../model/workspace/graph-genealogy-relatives";
import { GraphGenealogyCharacterDetails } from "./graph-genealogy-character-details";

const copy = messages.relationships.workspace.genealogy;

const neighborCopy = messages.relationships.workspace.neighborGroups;

const treeCopy = messages.relationships.workspace.tree;

const translateGenealogy = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.genealogy",
});

const translateTree = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.tree",
});

const translateKinRole = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.kinRoles",
});

const translateNeighbor = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.neighborGroups",
});

const NED = makeRelationshipGraphNode({
  id: "e1e1e1e1-0000-4000-8000-000000000001",
  name: "Eddard Stark",
});

const RICKARD = makeRelationshipGraphNode({
  gender: "male",
  id: "e1e1e1e1-0000-4000-8000-000000000002",
  name: "Rickard Stark",
});

const ROBB = makeRelationshipGraphNode({
  gender: "male",
  id: "e1e1e1e1-0000-4000-8000-000000000003",
  name: "Robb Stark",
});

const SANSA = makeRelationshipGraphNode({
  gender: "female",
  id: "e1e1e1e1-0000-4000-8000-000000000004",
  name: "Sansa Stark",
});

const CATELYN = makeRelationshipGraphNode({
  gender: "female",
  id: "e1e1e1e1-0000-4000-8000-000000000005",
  name: "Catelyn Tully",
});

const BENJEN = makeRelationshipGraphNode({
  gender: "male",
  id: "e1e1e1e1-0000-4000-8000-000000000006",
  name: "Benjen Stark",
});

const JON = makeRelationshipGraphNode({
  id: "e1e1e1e1-0000-4000-8000-000000000007",
  name: "Jon Snow",
});

const LYANNA = makeRelationshipGraphNode({
  gender: "female",
  id: "e1e1e1e1-0000-4000-8000-000000000008",
  name: "Lyanna Stark",
});

const NODES = new Map(
  [NED, RICKARD, ROBB, SANSA, CATELYN, BENJEN, JON, LYANNA].map((node) => [node.id, node] as const),
);

const FAMILY: readonly TreeEdgeEntry[] = [
  lineage({ childId: NED.id, parentId: RICKARD.id }),
  lineage({ childId: ROBB.id, parentId: NED.id }),
  lineage({ childId: SANSA.id, parentId: NED.id }),
  bond({ group: "marriages", target: CATELYN.id, type: "spouse_of" }),
  bond({ group: "siblings", target: BENJEN.id, type: "sibling_of" }),
];

const SISTER_WIFE: readonly TreeEdgeEntry[] = [
  bond({ group: "siblings", target: LYANNA.id, type: "sibling_of" }),
  bond({ group: "marriages", target: LYANNA.id, type: "spouse_of" }),
];

const LYANNA_ROLES = {
  sister: translateKinRole("sibling", { gender: "female" }),
  wife: translateKinRole("spouse", { gender: "female" }),
} as const;

const SIDE_HINT_LEAD = treeCopy.panel.sideHint.slice(0, treeCopy.panel.sideHint.indexOf("{name}"));

const EXPAND_LEAD = copy.panel.expand.slice(0, copy.panel.expand.indexOf("{"));

function bond({
  group,
  target,
  type,
}: {
  group: TreeOptionKey;
  target: string;
  type: RelationshipType;
}): TreeEdgeEntry {
  return {
    edge: makeRelationshipGraphEdge({ id: `${type}:${target}`, source: NED.id, target, type }),
    group,
    kind: "auxiliary",
  };
}

function groupList(groupId: GraphNeighborGroupId) {
  return within(screen.getByRole("list", { name: neighborCopy.groups[groupId] }));
}

function groupTriggerName({ count, groupId }: { count: number; groupId: GraphNeighborGroupId }) {
  return `${neighborCopy.groups[groupId]}, ${translateNeighbor("characterCount", { count })}`;
}

function lineage({ childId, parentId }: { childId: string; parentId: string }): TreeEdgeEntry {
  return {
    childId,
    edge: makeRelationshipGraphEdge({
      source: parentId,
      target: childId,
      type: "biological_parent_of",
    }),
    kind: "lineage",
    lineageKind: "biological",
    parentId,
  };
}

function relativeButton(name: string) {
  return screen.getByRole("button", { name: new RegExp(name) });
}

function renderDetails({
  entries = FAMILY,
  node = NED,
  ...overrides
}: Partial<ComponentProps<typeof GraphGenealogyCharacterDetails>> & {
  entries?: readonly TreeEdgeEntry[];
} = {}) {
  renderWithProviders(
    <GraphGenealogyCharacterDetails
      anchorName={null}
      collapse={null}
      generation={2}
      groups={toGenealogyRelativeGroups({
        characterId: node.id,
        entries,
        nameOf: (id) => NODES.get(id)?.name ?? id,
      })}
      isHidden={() => false}
      node={node}
      nodeOf={(id) => NODES.get(id)}
      onGoToRelative={vi.fn()}
      {...overrides}
    />,
  );
}

describe("GraphGenealogyCharacterDetails header", () => {
  it("names the character and counts its generation from the first", () => {
    renderDetails({ generation: 2 });

    expect(screen.getByRole("heading", { level: 3, name: NED.name })).toBeInTheDocument();
    expect(screen.getByText(translateTree("generation.ordinal", { value: 3 }))).toBeInTheDocument();
  });

  it("says the generation is unknown when the tree places none", () => {
    renderDetails({ generation: null });

    expect(screen.getByText(copy.panel.generationUnknown)).toBeInTheDocument();
    expect(screen.queryByText(treeCopy.panel.generationUnconfirmed)).not.toBeInTheDocument();
  });

  it("explains through whom a side relative is shown", () => {
    renderDetails({ anchorName: RICKARD.name, generation: null });

    expect(
      screen.getByText(translateTree("panel.sideHint", { name: RICKARD.name })),
    ).toBeInTheDocument();
  });

  it.each([
    { anchorName: null, character: "a side relative with no anchor", generation: null },
    { anchorName: RICKARD.name, character: "a character with a known generation", generation: 2 },
  ])("gives no side hint to $character", ({ anchorName, generation }) => {
    renderDetails({ anchorName, generation });

    expect(screen.queryByText(new RegExp(`^${SIDE_HINT_LEAD}`))).not.toBeInTheDocument();
  });

  it("shows no counter cards", () => {
    renderDetails();

    expect(screen.queryByLabelText(treeCopy.panel.stats.label)).not.toBeInTheDocument();
  });
});

describe("GraphGenealogyCharacterDetails relatives", () => {
  it("titles the list of relatives as family connections", () => {
    renderDetails();

    expect(
      screen.getByRole("heading", { level: 3, name: neighborCopy.titles.family }),
    ).toBeInTheDocument();
  });

  it("heads every group the character has relatives in with its count", () => {
    renderDetails();

    for (const name of [
      groupTriggerName({ count: 1, groupId: "parents" }),
      groupTriggerName({ count: 2, groupId: "children" }),
      groupTriggerName({ count: 1, groupId: "siblings" }),
      groupTriggerName({ count: 1, groupId: "spouses" }),
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("lists each relative under the heading of its group", () => {
    renderDetails();

    expect(groupList("children").getAllByRole("button")).toEqual([
      relativeButton(ROBB.name),
      relativeButton(SANSA.name),
    ]);
    expect(
      groupList("parents").getByRole("button", { name: new RegExp(RICKARD.name) }),
    ).toBeInTheDocument();
  });

  it("leaves out the headings of groups the character has no relative in", () => {
    renderDetails({
      entries: [
        lineage({ childId: NED.id, parentId: RICKARD.id }),
        lineage({ childId: ROBB.id, parentId: NED.id }),
      ],
    });

    expect(
      screen.getByRole("button", { name: groupTriggerName({ count: 1, groupId: "parents" }) }),
    ).toBeInTheDocument();
    for (const groupId of ["siblings", "spouses", "relatives"] as const) {
      expect(
        screen.queryByRole("button", {
          name: (name) => name.startsWith(neighborCopy.groups[groupId]),
        }),
      ).not.toBeInTheDocument();
    }
  });

  it("counts a relative listed in two groups once", () => {
    renderDetails({
      entries: [
        ...SISTER_WIFE,
        bond({ group: "siblings", target: BENJEN.id, type: "sibling_of" }),
        bond({ group: "marriages", target: CATELYN.id, type: "spouse_of" }),
      ],
    });

    expect(screen.getByText(translateNeighbor("characterCount", { count: 3 }))).toBeInTheDocument();
  });

  it("goes to the relative its button names", async () => {
    const onGoToRelative = vi.fn();
    renderDetails({ onGoToRelative });

    await userEvent.click(relativeButton(CATELYN.name));

    expect(onGoToRelative).toHaveBeenCalledExactlyOnceWith(CATELYN.id);
  });

  it("shows under every relative the relationship type its button names", () => {
    renderDetails();

    for (const relative of [RICKARD, ROBB, CATELYN]) {
      const button = relativeButton(relative.name);
      const role = (button.getAttribute("aria-label") ?? "").replace(
        translateGenealogy("panel.openRelative", { name: relative.name, role: "" }),
        "",
      );
      expect(role).not.toBe("");
      expect(within(button).getByText(role)).toBeInTheDocument();
    }
  });

  it("names a female parent as mother", () => {
    const mother = translateKinRole("parent", { gender: "female" });
    renderDetails({ entries: [lineage({ childId: ROBB.id, parentId: CATELYN.id })], node: ROBB });

    const button = screen.getByRole("button", {
      name: translateGenealogy("panel.openRelative", { name: CATELYN.name, role: mother }),
    });
    expect(within(button).getByText(mother)).toBeInTheDocument();
  });

  it("names a male child as son", () => {
    const son = translateKinRole("child", { gender: "male" });
    renderDetails();

    const button = screen.getByRole("button", {
      name: translateGenealogy("panel.openRelative", { name: ROBB.name, role: son }),
    });
    expect(within(button).getByText(son)).toBeInTheDocument();
  });

  it("shows each role of a sister who is also a wife as its own chip in both her groups", () => {
    renderDetails({ entries: SISTER_WIFE });

    for (const groupId of ["siblings", "spouses"] as const) {
      const button = groupList(groupId).getByRole("button", { name: new RegExp(LYANNA.name) });
      expect(within(button).getByText(LYANNA_ROLES.sister)).toBeInTheDocument();
      expect(within(button).getByText(LYANNA_ROLES.wife)).toBeInTheDocument();
    }
  });

  it("names both roles of a sister who is also a wife in her button", () => {
    renderDetails({ entries: SISTER_WIFE });

    expect(
      groupList("siblings").getByRole("button", {
        name: translateGenealogy("panel.openRelative", {
          name: LYANNA.name,
          role: [LYANNA_ROLES.sister, LYANNA_ROLES.wife].join(
            messages.relationships.kinRoles.listSeparator,
          ),
        }),
      }),
    ).toBeInTheDocument();
  });

  it("gives a child without a known gender the neutral child role", () => {
    const child = translateKinRole("child", { gender: "other" });
    renderDetails({ entries: [lineage({ childId: JON.id, parentId: NED.id })] });

    const button = screen.getByRole("button", {
      name: translateGenealogy("panel.openRelative", { name: JON.name, role: child }),
    });
    expect(within(button).getByText(child)).toBeInTheDocument();
  });

  it("names each relative's role by that relative's gender", () => {
    renderDetails({
      nodeOf: (id) => {
        const relative = NODES.get(id);
        if (relative === undefined) return undefined;
        if (id === CATELYN.id) return { ...relative, gender: "female" };
        if (id === ROBB.id) return { ...relative, gender: "unknown" };
        return id === RICKARD.id ? { ...relative, gender: "male" } : relative;
      },
    });

    expect(
      within(relativeButton(CATELYN.name)).getByText(
        translateKinRole("spouse", { gender: "female" }),
      ),
    ).toBeInTheDocument();
    expect(
      within(relativeButton(RICKARD.name)).getByText(
        translateKinRole("parent", { gender: "male" }),
      ),
    ).toBeInTheDocument();
    expect(
      within(relativeButton(ROBB.name)).getByText(translateKinRole("child", { gender: "other" })),
    ).toBeInTheDocument();
  });

  it("marks a relative hidden in a collapsed branch", () => {
    renderDetails({ isHidden: (id) => id === SANSA.id });

    expect(within(relativeButton(SANSA.name)).getByText(copy.search.collapsed)).toBeInTheDocument();
    expect(relativeButton(SANSA.name)).toHaveAccessibleName(
      new RegExp(`, ${copy.search.collapsed}$`),
    );
    expect(relativeButton(ROBB.name)).not.toHaveAccessibleName(new RegExp(copy.search.collapsed));
    expect(
      within(relativeButton(ROBB.name)).queryByText(copy.search.collapsed),
    ).not.toBeInTheDocument();
  });
});

describe("GraphGenealogyCharacterDetails collapse", () => {
  it("puts the collapse action after the header and the actions between it and the list", () => {
    renderDetails({
      actions: <button type="button">{copy.panel.findPath}</button>,
      collapse: { hidden: 0, isCollapsed: false, onToggle: vi.fn() },
    });

    const header = screen.getByRole("heading", { level: 3, name: NED.name });
    const collapse = screen.getByRole("button", { name: copy.panel.collapse });
    const action = screen.getByRole("button", { name: copy.panel.findPath });
    const list = screen.getByRole("heading", { level: 3, name: neighborCopy.titles.family });
    expect(header.compareDocumentPosition(collapse)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(collapse.compareDocumentPosition(action)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(action.compareDocumentPosition(list)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("collapses the descendants from the action", async () => {
    const onToggle = vi.fn();
    renderDetails({ collapse: { hidden: 0, isCollapsed: false, onToggle } });

    await userEvent.click(screen.getByRole("button", { name: copy.panel.collapse }));

    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("offers to show the hidden descendants once collapsed", () => {
    renderDetails({ collapse: { hidden: 5, isCollapsed: true, onToggle: vi.fn() } });

    expect(
      screen.getByRole("button", { name: translateGenealogy("panel.expand", { count: 5 }) }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.panel.collapse })).not.toBeInTheDocument();
  });

  it("offers no collapse action to a character without descendants", () => {
    renderDetails({ collapse: null });

    expect(screen.queryByRole("button", { name: copy.panel.collapse })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: (name) => name.startsWith(EXPAND_LEAD) }),
    ).not.toBeInTheDocument();
  });
});
