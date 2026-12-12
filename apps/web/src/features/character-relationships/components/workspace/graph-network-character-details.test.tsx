import type { CharacterGraphNodeView } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphNeighborGroupId } from "../../model/workspace/graph-neighbor-group-config";
import type {
  GraphNeighborRole,
  GraphNeighborTypedRole,
} from "../../model/workspace/graph-neighbor-role";
import type { GraphPairSemantics } from "../../model/workspace/graph-person-semantics";
import type { GraphNetworkCharacterConnection } from "./graph-network-character-details";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { GraphNetworkCharacterDetails } from "./graph-network-character-details";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

const copy = {
  character: messages.relationships.workspace.networkPanel.character,
  groups: messages.relationships.workspace.neighborGroups,
  importance: messages.characters.importance,
  kin: messages.relationships.kinRoles,
  panel: messages.relationships.workspace.panel,
  scope: messages.relationships.workspace.network.stats.scope,
  types: messages.relationships.types,
};

const translate = {
  kin: createTranslator({ locale: "uk", messages, namespace: "relationships.kinRoles" }),
  workspace: createTranslator({ locale: "uk", messages, namespace: "relationships.workspace" }),
};

const BOOK_ID = RELATIONSHIP_FIXTURE.book.id;

const NODE = makeRelationshipGraphNode({
  id: "0d0d0d0d-0000-4000-8000-000000000001",
  name: "Arya Stark",
});

const GROUPS = { home: "House Stark", outside: "Brotherhood" } as const;

const SEMANTICS: GraphPairSemantics = {
  direction: { kind: "symmetric" },
  maskedCount: 0,
  relationshipCount: 2,
  singleEdge: null,
  tone: "mixed",
  visibleTypes: ["sibling_of", "ally_of"],
};

const CAST = {
  beric: makeRelationshipGraphNode({ gender: "male", id: "beric", name: "Beric Dondarrion" }),
  jon: makeRelationshipGraphNode({ gender: "male", id: "jon", name: "Jon Snow" }),
  sandor: makeRelationshipGraphNode({ gender: "male", id: "sandor", name: "Sandor Clegane" }),
};

const ROLES = {
  ally: roleOf({ category: "social", edgeId: "edge-ally", type: "ally_of" }),
  enemy: roleOf({ category: "conflict", edgeId: "edge-enemy", type: "enemy_of" }),
  sibling: roleOf({ edgeId: "edge-sibling", type: "sibling_of" }),
} satisfies Record<string, GraphNeighborRole>;

const CONNECTIONS = [
  connectionOf(CAST.jon, [ROLES.sibling, ROLES.ally]),
  connectionOf(CAST.beric, [ROLES.ally], { otherGroupLabel: GROUPS.outside }),
  connectionOf(CAST.sandor, [ROLES.enemy]),
];

function connectionOf(
  other: CharacterGraphNodeView,
  roles: readonly GraphNeighborRole[],
  overrides: Partial<GraphNetworkCharacterConnection> = {},
): GraphNetworkCharacterConnection {
  return {
    connectionId: `connection-${other.id}`,
    other,
    otherGroupLabel: null,
    roles,
    semantics: SEMANTICS,
    ...overrides,
  };
}

function openPair(label: string, name: string) {
  return translate.workspace("networkPanel.character.pairs.open", { label, name });
}

function relatedCount(count: number) {
  return translate.workspace("networkPanel.character.related", { count });
}

function renderDetails(
  overrides: Partial<ComponentProps<typeof GraphNetworkCharacterDetails>> = {},
) {
  renderWithProviders(
    <GraphNetworkCharacterDetails
      bookId={BOOK_ID}
      connections={CONNECTIONS}
      groupLabel={GROUPS.home}
      isPartial={false}
      node={NODE}
      onExploreAround={vi.fn()}
      onFindPath={vi.fn()}
      onOpenConnection={vi.fn()}
      onOpenTree={vi.fn()}
      {...overrides}
    />,
  );
}

function roleOf(
  role: Partial<GraphNeighborTypedRole> & Pick<GraphNeighborTypedRole, "edgeId" | "type">,
): GraphNeighborTypedRole {
  return {
    category: "family",
    direction: "symmetric",
    kind: "visible",
    manualLabel: null,
    ...role,
  };
}

function rowIn(groupId: GraphNeighborGroupId, other: CharacterGraphNodeView) {
  const group = screen.getByRole("list", { name: copy.groups.groups[groupId] });
  return within(group).getByRole("button", { name: (name) => name.includes(other.displayName) });
}

describe("GraphNetworkCharacterDetails", () => {
  it("heads the panel with the character's name", () => {
    renderDetails();

    expect(screen.getByRole("heading", { level: 3, name: NODE.displayName })).toBeInTheDocument();
  });

  it("shows the character's initial where the character has no portrait", () => {
    renderDetails();

    expect(screen.getByText("A")).toBeInTheDocument();
  });

  it("counts three distinct neighbours as 3 related characters", () => {
    renderDetails();

    expect(screen.getByText(relatedCount(3))).toBeInTheDocument();
  });

  it("counts a neighbour reached through two pair records once", () => {
    renderDetails({
      connections: [
        connectionOf(CAST.jon, [ROLES.sibling]),
        connectionOf(CAST.jon, [ROLES.ally], { connectionId: "connection-jon-second" }),
        connectionOf(CAST.beric, [ROLES.ally]),
      ],
    });

    expect(screen.getByText(relatedCount(2))).toBeInTheDocument();
  });

  it("shows no counter region beside the direct connections", () => {
    renderDetails();

    expect(screen.getAllByRole("region")).toEqual([
      screen.getByRole("region", { name: copy.groups.titles.direct }),
    ]);
  });

  it("notes a partial network that the count covers only the received part", () => {
    renderDetails({ isPartial: true });

    expect(screen.getByText(copy.scope.partial)).toBeInTheDocument();
  });

  it("leaves the partial network note out when the whole network was received", () => {
    renderDetails();

    expect(screen.queryByText(copy.scope.partial)).not.toBeInTheDocument();
  });

  it("names the character's group in a badge", () => {
    renderDetails();

    expect(
      screen.getByText(translate.workspace("networkPanel.character.group", { name: GROUPS.home })),
    ).toBeInTheDocument();
  });

  it("shows no group badge for a character without a known group", () => {
    renderDetails({ groupLabel: null });
    const groupPrefix = translate.workspace("networkPanel.character.group", { name: "" }).trim();

    expect(screen.queryByText((text) => text.startsWith(groupPrefix))).not.toBeInTheDocument();
  });

  it.each([
    { badges: 1, importance: "central" },
    { badges: 0, importance: "not_specified" },
  ] as const)("shows $badges importance badge for $importance", ({ badges, importance }) => {
    renderDetails({ node: makeRelationshipGraphNode({ importance }) });

    const label = translate.workspace("panel.person.importance", {
      label: copy.importance[importance],
    });
    expect(screen.queryAllByText(label)).toHaveLength(badges);
  });

  it.each([
    { badges: 1, isFavorite: true },
    { badges: 0, isFavorite: false },
  ])("shows $badges favorite badge when the favorite flag is $isFavorite", (example) => {
    renderDetails({ node: makeRelationshipGraphNode({ isFavorite: example.isFavorite }) });

    expect(screen.queryAllByText(copy.panel.character.favorite)).toHaveLength(example.badges);
  });

  it("offers exploring around first, then the tree and the path, and no map focus", () => {
    renderDetails({ connections: [] });

    const { actions } = copy.character;
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      actions.around,
      actions.tree,
      actions.path,
    ]);
  });

  it("explores the map around the character", async () => {
    const onExploreAround = vi.fn();
    renderDetails({ onExploreAround });

    await userEvent.click(screen.getByRole("button", { name: copy.character.actions.around }));

    expect(onExploreAround).toHaveBeenCalledOnce();
  });

  it("searches a path from the character", async () => {
    const onFindPath = vi.fn();
    renderDetails({ onFindPath });

    await userEvent.click(screen.getByRole("button", { name: copy.character.actions.path }));

    expect(onFindPath).toHaveBeenCalledOnce();
  });

  it("opens the family tree of the character", async () => {
    const onOpenTree = vi.fn();
    const onExploreAround = vi.fn();
    renderDetails({ onExploreAround, onOpenTree });

    await userEvent.click(screen.getByRole("button", { name: copy.character.actions.tree }));

    expect(onOpenTree).toHaveBeenCalledOnce();
    expect(onExploreAround).not.toHaveBeenCalled();
  });

  it("links the character's profile within the book", () => {
    renderDetails();

    expect(screen.getByRole("link", { name: copy.character.actions.profile })).toHaveAttribute(
      "href",
      `/characters/${NODE.id}?tab=books&bookId=${BOOK_ID}`,
    );
  });

  it("heads the pair list with the direct connections title", () => {
    renderDetails();

    expect(
      screen.getByRole("heading", { level: 3, name: copy.groups.titles.direct }),
    ).toBeInTheDocument();
  });

  it("names a pair from another group by the character and that group", () => {
    renderDetails();

    const inGroup = translate.workspace("networkPanel.character.pairs.nameInGroup", {
      group: GROUPS.outside,
      name: CAST.beric.displayName,
    });
    expect(
      screen.getByRole("button", { name: openPair(copy.types.ally_of, inGroup) }),
    ).toBeInTheDocument();
  });

  it("names a pair by the neighbour and the relation alone, with no map note", () => {
    renderDetails();

    expect(
      screen.getByRole("button", { name: openPair(copy.types.enemy_of, CAST.sandor.displayName) }),
    ).toBeInTheDocument();
  });

  it("lists a character with roles in two groups under both groups", () => {
    renderDetails();

    expect(rowIn("siblings", CAST.jon)).toBeInTheDocument();
    expect(rowIn("social", CAST.jon)).toBeInTheDocument();
  });

  it("opens the clicked pair by its connection id", async () => {
    const onOpenConnection = vi.fn();
    renderDetails({ onOpenConnection });

    await userEvent.click(rowIn("social", CAST.beric));

    expect(onOpenConnection).toHaveBeenCalledExactlyOnceWith("connection-beric");
  });

  it("names a child pair by the child role instead of the stored parent type", () => {
    const child = makeRelationshipGraphNode({ id: "child", name: "Aegon III" });
    const semantics: GraphPairSemantics = {
      direction: { kind: "directed", sourceId: NODE.id, targetId: child.id },
      maskedCount: 0,
      relationshipCount: 1,
      singleEdge: makeRelationshipGraphEdge({
        source: NODE.id,
        target: child.id,
        type: "biological_parent_of",
      }),
      tone: "family",
      visibleTypes: ["biological_parent_of"],
    };
    const role = roleOf({
      direction: "otherToSelected",
      edgeId: "edge-child",
      type: "biological_child_of",
    });
    renderDetails({ connections: [connectionOf(child, [role], { semantics })] });

    const childRole = translate.kin("child", { gender: "other" });
    const parentRole = translate.kin("parent", { gender: "other" });
    const row = screen.getByRole("button", { name: openPair(childRole, child.displayName) });
    expect(within(row).getByText(childRole)).toBeInTheDocument();
    expect(within(row).queryByText(parentRole)).not.toBeInTheDocument();
  });

  it("shows a half brother who is also an enemy as two chips and the shared parent hint", () => {
    const halfBrother = makeRelationshipGraphNode({
      gender: "male",
      id: "half-brother",
      name: "Aegon II Targaryen",
    });
    const halfSibling = roleOf({ edgeId: "edge-half", type: "half_sibling_of" });
    renderDetails({ connections: [connectionOf(halfBrother, [halfSibling, ROLES.enemy])] });

    const brother = translate.kin("halfSibling", { gender: "male" });
    const row = rowIn("siblings", halfBrother);
    expect(within(row).getByText(brother)).toBeInTheDocument();
    expect(within(row).getByText(copy.types.enemy_of)).toBeInTheDocument();
    expect(within(row).getByText(copy.kin.halfSiblingHint)).toBeInTheDocument();
  });
});
