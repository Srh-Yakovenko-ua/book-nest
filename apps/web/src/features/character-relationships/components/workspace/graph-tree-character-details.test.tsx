import type { CharacterGraphNodeView } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphNeighborGroupId } from "../../model/workspace/graph-neighbor-group-config";
import type { TreeRelative } from "../../model/workspace/graph-tree-relatives";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { toGraphNeighborTreeRole } from "../../model/workspace/graph-neighbor-role";
import { GraphTreeCharacterDetails } from "./graph-tree-character-details";

const copy = {
  groups: messages.relationships.workspace.neighborGroups,
  kin: messages.relationships.kinRoles,
  reverse: messages.relationships.reverseTypes,
  statsAbout: messages.relationships.workspace.panel.statsAbout,
  tree: messages.relationships.workspace.tree.panel,
  types: messages.relationships.types,
};

const translate = {
  kin: createTranslator({ locale: "uk", messages, namespace: "relationships.kinRoles" }),
  panel: createTranslator({
    locale: "uk",
    messages,
    namespace: "relationships.workspace.tree.panel",
  }),
};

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

const SPOUSE = makeRelationshipGraphNode({
  gender: "male",
  id: "spouse-daemon",
  name: "Daemon Targaryen",
});

const RELATIVE_NODES = [MOTHER, CHILD, SISTER_WIFE, HALF_BROTHER, ORIGINAL, CLONE, SPOUSE];

const MOTHER_RELATIVE = withRoles({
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
});

const CHILD_RELATIVE = withRoles({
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
});

const SISTER_WIFE_RELATIVE = withRoles({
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
});

const HALF_BROTHER_RELATIVE = withRoles({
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
});

const ORIGINAL_RELATIVE = withRoles({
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
});

const CLONE_RELATIVE = withRoles({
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
});

const SPOUSE_RELATIVE = withRoles({
  connectionId: "connection-spouse",
  entries: [
    {
      edge: makeRelationshipGraphEdge({
        directionality: "symmetric",
        id: "edge-spouse",
        source: NODE.id,
        target: SPOUSE.id,
        type: "spouse_of",
      }),
      group: "marriages",
      kind: "auxiliary",
    },
  ],
  otherId: SPOUSE.id,
  rank: 1,
});

const MASKED_SPOUSE_RELATIVE = withRoles({
  connectionId: "connection-masked-spouse",
  entries: [
    {
      edge: makeRelationshipGraphEdge({
        directionality: "symmetric",
        id: "edge-masked-spouse",
        source: NODE.id,
        target: SPOUSE.id,
        type: "spouse_of",
        typeHidden: true,
      }),
      group: "marriages",
      kind: "auxiliary",
    },
  ],
  otherId: SPOUSE.id,
  rank: 1,
});

const SIDE_PLACEMENT = { anchorId: SPOUSE.id, generation: null, isRoot: false } as const;

const SIDE_NOTE_LEAD = copy.tree.sideNote.withoutKinship.slice(
  0,
  copy.tree.sideNote.withoutKinship.indexOf("{name}"),
);

const SIDE_HINT_LEAD = copy.tree.sideHint.slice(0, copy.tree.sideHint.indexOf("{name}"));

const FAMILY = [MOTHER_RELATIVE, SISTER_WIFE_RELATIVE, HALF_BROTHER_RELATIVE];

async function openStatsAbout() {
  await userEvent.click(within(statsRegion()).getByRole("button", { name: copy.statsAbout.title }));
  return screen.findByRole("dialog", { name: copy.statsAbout.title });
}

function renderDetails(
  relatives: readonly TreeRelative[],
  overrides: Partial<ComponentProps<typeof GraphTreeCharacterDetails>> = {},
) {
  return renderWithProviders(
    <GraphTreeCharacterDetails
      anchorId={null}
      generation={0}
      isRoot
      node={NODE}
      nodeOf={(id) => RELATIVE_NODES.find((candidate) => candidate.id === id)}
      onOpenConnection={vi.fn()}
      relatives={relatives}
      treeCharacters={3}
      {...overrides}
    />,
  );
}

function rowIn(groupId: GraphNeighborGroupId, other: CharacterGraphNodeView) {
  const group = screen.getByRole("list", { name: copy.groups.groups[groupId] });
  return within(group).getByRole("button", { name: (name) => name.includes(other.displayName) });
}

function statsRegion() {
  return screen.getByRole("region", { name: copy.tree.stats.label });
}

function textsOf(elements: readonly HTMLElement[]) {
  return elements.map((element) => element.textContent);
}

function withRoles(relative: Omit<TreeRelative, "roles">): TreeRelative {
  return {
    ...relative,
    roles: relative.entries.map((entry) => toGraphNeighborTreeRole({ entry, selectedId: NODE.id })),
  };
}

describe("GraphTreeCharacterDetails", () => {
  it("names a female parent among the relatives as mother", () => {
    renderDetails([MOTHER_RELATIVE]);

    const mother = translate.kin("parent", { gender: "female" });
    const row = screen.getByRole("button", {
      name: translate.panel("openRelative", { label: mother, name: MOTHER.displayName }),
    });
    expect(within(row).getByText(mother)).toBeInTheDocument();
  });

  it("names a child of unknown gender among the relatives with the neutral child role", () => {
    renderDetails([CHILD_RELATIVE]);

    const child = translate.kin("child", { gender: "other" });
    const row = screen.getByRole("button", {
      name: translate.panel("openRelative", { label: child, name: CHILD.displayName }),
    });
    expect(within(row).getByText(child)).toBeInTheDocument();
  });

  it("shows the sister and wife roles of one relative as separate chips", () => {
    renderDetails([SISTER_WIFE_RELATIVE]);

    const sister = translate.kin("sibling", { gender: "female" });
    const wife = translate.kin("spouse", { gender: "female" });
    const row = rowIn("siblings", SISTER_WIFE);
    expect(within(row).getByText(sister)).toBeInTheDocument();
    expect(within(row).getByText(wife)).toBeInTheDocument();
    expect(within(row).queryByText(`${sister} · ${wife}`)).not.toBeInTheDocument();
  });

  it("names a relative with two roles by both roles in the row label", () => {
    renderDetails([SISTER_WIFE_RELATIVE]);

    const roles = [
      translate.kin("sibling", { gender: "female" }),
      translate.kin("spouse", { gender: "female" }),
    ];
    expect(
      screen.getByRole("button", {
        name: translate.panel("openRelative", {
          label: roles.join(copy.kin.listSeparator),
          name: SISTER_WIFE.displayName,
        }),
      }),
    ).toBeInTheDocument();
  });

  it("keeps the shared parent hint on a second line for a half sibling relative", () => {
    renderDetails([HALF_BROTHER_RELATIVE]);

    const brother = translate.kin("halfSibling", { gender: "male" });
    const row = screen.getByRole("button", { name: new RegExp(HALF_BROTHER.displayName) });
    expect(within(row).getByText(brother)).toBeInTheDocument();
    expect(within(row).getByText(copy.kin.halfSiblingHint)).toBeInTheDocument();
  });

  it("counts distinct relatives, their distinct relationships and the tree characters", () => {
    renderDetails(FAMILY, { treeCharacters: 12 });

    expect(textsOf(within(statsRegion()).getAllByRole("listitem"))).toEqual([
      `${copy.tree.stats.relatives}3`,
      `${copy.tree.stats.relationships}4`,
      `${copy.tree.stats.characters}12`,
    ]);
  });

  it("gives the counters one info button named by the popover title", () => {
    renderDetails(FAMILY);

    expect(within(statsRegion()).getByRole("button")).toHaveAccessibleName(copy.statsAbout.title);
  });

  it("defines the three counters under the title of the info popover", async () => {
    renderDetails(FAMILY);

    const dialog = await openStatsAbout();

    expect(within(dialog).getByText(copy.statsAbout.title)).toBeInTheDocument();
    expect(textsOf(within(dialog).getAllByRole("term"))).toEqual([
      copy.tree.stats.relatives,
      copy.tree.stats.relationships,
      copy.tree.stats.characters,
    ]);
    expect(textsOf(within(dialog).getAllByRole("definition"))).toEqual([
      copy.tree.stats.explain.relatives,
      copy.tree.stats.explain.relationships,
      copy.tree.stats.explain.characters,
    ]);
  });

  it("illustrates the counters with a relative who is both brother and husband", async () => {
    renderDetails(FAMILY);

    const dialog = await openStatsAbout();

    const brother = translate.kin("sibling", { gender: "male" });
    const husband = translate.kin("spouse", { gender: "male" });
    expect(within(dialog).getByText(brother)).toBeInTheDocument();
    expect(within(dialog).getByText(husband)).toBeInTheDocument();
    expect(within(dialog).getByText(copy.tree.stats.explain.example)).toBeInTheDocument();
  });

  it("places the actions between the counters and the relative list", () => {
    renderDetails(FAMILY, { actions: <button type="button">{copy.tree.makeCenter}</button> });

    const action = screen.getByRole("button", { name: copy.tree.makeCenter });
    const list = screen.getByRole("heading", { level: 3, name: copy.groups.titles.family });
    expect(statsRegion().compareDocumentPosition(action)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(list.compareDocumentPosition(action)).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  it("heads the relative list with the family title", () => {
    renderDetails(FAMILY);

    expect(
      screen.getByRole("heading", { level: 3, name: copy.groups.titles.family }),
    ).toBeInTheDocument();
  });

  it("files a relative under the open group trigger of each of its roles", () => {
    renderDetails([SISTER_WIFE_RELATIVE]);

    for (const groupId of ["siblings", "spouses"] as const) {
      const label = copy.groups.groups[groupId];
      expect(
        screen.getByRole("button", { expanded: true, name: (name) => name.startsWith(label) }),
      ).toBeInTheDocument();
      expect(rowIn(groupId, SISTER_WIFE)).toBeInTheDocument();
    }
  });

  it("opens the relationship of the clicked relative by its connection id", async () => {
    const onOpenConnection = vi.fn();
    renderDetails(FAMILY, { onOpenConnection });

    await userEvent.click(rowIn("spouses", SISTER_WIFE));

    expect(onOpenConnection).toHaveBeenCalledExactlyOnceWith(SISTER_WIFE_RELATIVE.connectionId);
  });

  it("names the original of the selected clone by the reverse role of the clone type", () => {
    renderDetails([ORIGINAL_RELATIVE]);

    const row = rowIn("supernatural", ORIGINAL);
    expect(row).toHaveAccessibleName(
      translate.panel("openRelative", { label: copy.reverse.clone_of, name: ORIGINAL.displayName }),
    );
    expect(within(row).getByText(copy.reverse.clone_of)).toBeInTheDocument();
  });

  it("names the clone of the selected original by the clone type", () => {
    renderDetails([CLONE_RELATIVE]);

    const row = rowIn("supernatural", CLONE);
    expect(row).toHaveAccessibleName(
      translate.panel("openRelative", { label: copy.types.clone_of, name: CLONE.displayName }),
    );
    expect(within(row).getByText(copy.types.clone_of)).toBeInTheDocument();
  });
});

describe("GraphTreeCharacterDetails for a relative placed beside its anchor", () => {
  it("names the anchor and the spouse role of a relative married to it", () => {
    renderDetails([SPOUSE_RELATIVE], SIDE_PLACEMENT);

    expect(
      screen.getByText(
        translate.panel("sideNote.withKinship", {
          kinship: "чоловік",
          name: SPOUSE.displayName,
        }),
      ),
    ).toBeInTheDocument();
  });

  it.each([
    {
      relative: "a relative whose marriage to the anchor has a hidden type",
      relatives: [MASKED_SPOUSE_RELATIVE],
    },
    {
      relative: "a relative with no record linking it to the anchor",
      relatives: [MOTHER_RELATIVE],
    },
  ])("names only the anchor beside $relative", ({ relatives }) => {
    renderDetails(relatives, SIDE_PLACEMENT);

    expect(
      screen.getByText(translate.panel("sideNote.withoutKinship", { name: SPOUSE.displayName })),
    ).toBeInTheDocument();
  });

  it.each([
    { anchorId: null, character: "a side relative with no anchor", generation: null },
    { anchorId: SPOUSE.id, character: "a character with a known generation", generation: 1 },
  ])("gives no placement note to $character", ({ anchorId, generation }) => {
    renderDetails([SPOUSE_RELATIVE], { anchorId, generation, isRoot: false });

    expect(screen.queryByText(new RegExp(`^${SIDE_NOTE_LEAD}`))).not.toBeInTheDocument();
  });

  it("leaves the whole genealogy side hint out of the character branch", () => {
    renderDetails([SPOUSE_RELATIVE], SIDE_PLACEMENT);

    expect(screen.queryByText(new RegExp(`^${SIDE_HINT_LEAD}`))).not.toBeInTheDocument();
  });

  it("reads the generation of a relative placed beside its anchor as undefined", () => {
    renderDetails([SPOUSE_RELATIVE], SIDE_PLACEMENT);

    expect(screen.getByText(copy.tree.generationUnconfirmed)).toBeInTheDocument();
  });
});
