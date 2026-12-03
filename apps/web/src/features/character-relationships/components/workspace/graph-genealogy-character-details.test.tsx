import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GenealogyRelativeGroup } from "../../model/workspace/graph-genealogy-relatives";
import type { TreeEdgeEntry } from "../../model/workspace/graph-tree-scene";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { GraphGenealogyCharacterDetails } from "./graph-genealogy-character-details";

const copy = messages.relationships.workspace.genealogy;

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

const PARENTS: GenealogyRelativeGroup = {
  key: "parents",
  relatives: [
    { entries: [lineage({ childId: NED.id, parentId: RICKARD.id })], otherId: RICKARD.id },
  ],
};

const CHILDREN: GenealogyRelativeGroup = {
  key: "children",
  relatives: [
    { entries: [lineage({ childId: ROBB.id, parentId: NED.id })], otherId: ROBB.id },
    { entries: [lineage({ childId: SANSA.id, parentId: NED.id })], otherId: SANSA.id },
  ],
};

const PARTNERS: GenealogyRelativeGroup = {
  key: "partners",
  relatives: [
    {
      entries: [
        {
          edge: makeRelationshipGraphEdge({
            source: NED.id,
            target: CATELYN.id,
            type: "spouse_of",
          }),
          group: "marriages",
          kind: "auxiliary",
        },
      ],
      otherId: CATELYN.id,
    },
  ],
};

const SIBLINGS: GenealogyRelativeGroup = {
  key: "siblings",
  relatives: [
    {
      entries: [
        {
          edge: makeRelationshipGraphEdge({
            source: NED.id,
            target: BENJEN.id,
            type: "sibling_of",
          }),
          group: "siblings",
          kind: "auxiliary",
        },
      ],
      otherId: BENJEN.id,
    },
  ],
};

const OTHER: GenealogyRelativeGroup = {
  key: "other",
  relatives: [
    {
      entries: [
        {
          edge: makeRelationshipGraphEdge({ source: NED.id, target: JON.id, type: "relative_of" }),
          group: "distant",
          kind: "auxiliary",
        },
      ],
      otherId: JON.id,
    },
  ],
};

const SISTER_WIFE: GenealogyRelativeGroup = {
  key: "siblings",
  relatives: [
    {
      entries: [
        {
          edge: makeRelationshipGraphEdge({
            id: "e2e2e2e2-0000-4000-8000-000000000001",
            source: NED.id,
            target: LYANNA.id,
            type: "sibling_of",
          }),
          group: "siblings",
          kind: "auxiliary",
        },
        {
          edge: makeRelationshipGraphEdge({
            id: "e2e2e2e2-0000-4000-8000-000000000002",
            source: NED.id,
            target: LYANNA.id,
            type: "spouse_of",
          }),
          group: "marriages",
          kind: "auxiliary",
        },
      ],
      otherId: LYANNA.id,
    },
  ],
};

const HEADINGS = {
  children: translateGenealogy("panel.groups.children", { count: 2 }),
  other: translateGenealogy("panel.groups.other", { count: 1 }),
  parents: translateGenealogy("panel.groups.parents", { count: 1 }),
  partners: translateGenealogy("panel.groups.partners", { count: 1 }),
  siblings: translateGenealogy("panel.groups.siblings", { count: 1 }),
} as const;

const SIDE_HINT_LEAD = treeCopy.panel.sideHint.slice(0, treeCopy.panel.sideHint.indexOf("{name}"));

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

function renderDetails(
  overrides: Partial<ComponentProps<typeof GraphGenealogyCharacterDetails>> = {},
) {
  renderWithProviders(
    <GraphGenealogyCharacterDetails
      anchorName={null}
      collapse={null}
      generation={2}
      groups={[PARENTS, CHILDREN, PARTNERS, SIBLINGS, OTHER]}
      isHidden={() => false}
      node={NED}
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
  it("heads every group the character has relatives in with its count", () => {
    renderDetails();

    for (const heading of Object.values(HEADINGS)) {
      expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
    }
  });

  it("lists each relative under the heading of its group", () => {
    renderDetails();

    const children = screen.getByRole("region", { name: HEADINGS.children });
    expect(within(children).getAllByRole("button")).toEqual([
      relativeButton(ROBB.name),
      relativeButton(SANSA.name),
    ]);
    expect(
      within(screen.getByRole("region", { name: HEADINGS.parents })).getByRole("button", {
        name: new RegExp(RICKARD.name),
      }),
    ).toBeInTheDocument();
  });

  it("leaves out the headings of groups the character has no relative in", () => {
    renderDetails({ groups: [PARENTS, CHILDREN] });

    expect(screen.queryByRole("heading", { name: HEADINGS.partners })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: HEADINGS.siblings })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: HEADINGS.other })).not.toBeInTheDocument();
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
    renderDetails({
      groups: [
        {
          key: "parents",
          relatives: [
            { entries: [lineage({ childId: ROBB.id, parentId: CATELYN.id })], otherId: CATELYN.id },
          ],
        },
      ],
      node: ROBB,
    });

    const button = screen.getByRole("button", {
      name: translateGenealogy("panel.openRelative", { name: CATELYN.name, role: "Мати" }),
    });
    expect(within(button).getByText("Мати")).toBeInTheDocument();
  });

  it("names a male child as son", () => {
    renderDetails();

    const button = screen.getByRole("button", {
      name: translateGenealogy("panel.openRelative", { name: ROBB.name, role: "Син" }),
    });
    expect(within(button).getByText("Син")).toBeInTheDocument();
  });

  it("shows each role of a sister who is also a wife as its own chip", () => {
    renderDetails({ groups: [SISTER_WIFE] });

    const button = relativeButton(LYANNA.name);
    expect(within(button).getByText("Сестра")).toBeInTheDocument();
    expect(within(button).getByText("Дружина")).toBeInTheDocument();
    expect(within(button).queryByText("Сестра · Дружина")).not.toBeInTheDocument();
  });

  it("names both roles of a sister who is also a wife in her button", () => {
    renderDetails({ groups: [SISTER_WIFE] });

    expect(
      screen.getByRole("button", {
        name: translateGenealogy("panel.openRelative", {
          name: LYANNA.name,
          role: "Сестра, Дружина",
        }),
      }),
    ).toBeInTheDocument();
  });

  it("gives a child without a known gender the neutral child role", () => {
    renderDetails({
      groups: [
        {
          key: "children",
          relatives: [
            { entries: [lineage({ childId: JON.id, parentId: NED.id })], otherId: JON.id },
          ],
        },
      ],
    });

    const button = screen.getByRole("button", {
      name: translateGenealogy("panel.openRelative", { name: JON.name, role: "Дитина" }),
    });
    expect(within(button).getByText("Дитина")).toBeInTheDocument();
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
  it("puts the collapse action right after the children", () => {
    renderDetails({ collapse: { hidden: 0, isCollapsed: false, onToggle: vi.fn() } });

    const collapse = screen.getByRole("button", { name: copy.panel.collapse });
    expect(
      within(screen.getByRole("region", { name: HEADINGS.children }))
        .getAllByRole("button")
        .at(-1),
    ).toBe(collapse);
    expect(
      within(screen.getByRole("region", { name: HEADINGS.partners })).queryByRole("button", {
        name: copy.panel.collapse,
      }),
    ).not.toBeInTheDocument();
  });

  it("puts the collapse action under the list while the character has no children group", () => {
    renderDetails({
      collapse: { hidden: 0, isCollapsed: false, onToggle: vi.fn() },
      groups: [PARENTS, PARTNERS],
    });

    const collapse = screen.getByRole("button", { name: copy.panel.collapse });
    expect(screen.getAllByRole("button").at(-1)).toBe(collapse);
    expect(
      within(screen.getByRole("region", { name: HEADINGS.partners })).queryByRole("button", {
        name: copy.panel.collapse,
      }),
    ).not.toBeInTheDocument();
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
  });
});
