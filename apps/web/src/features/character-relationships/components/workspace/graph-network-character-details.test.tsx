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
  connectionOf(CAST.sandor, [ROLES.enemy], { isOnMap: false }),
];

function connectionOf(
  other: CharacterGraphNodeView,
  roles: readonly GraphNeighborRole[],
  overrides: Partial<GraphNetworkCharacterConnection> = {},
): GraphNetworkCharacterConnection {
  return {
    connectionId: `connection-${other.id}`,
    isOnMap: true,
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

async function openStatsAbout() {
  const name = copy.panel.statsAbout.title;
  await userEvent.click(within(statsRegion()).getByRole("button", { name }));
  return screen.findByRole("dialog", { name });
}

function renderDetails(
  overrides: Partial<ComponentProps<typeof GraphNetworkCharacterDetails>> = {},
) {
  renderWithProviders(
    <GraphNetworkCharacterDetails
      bookId={BOOK_ID}
      connections={CONNECTIONS}
      counts={{ pairsAvailable: 6, pairsOnMap: 2, relationsAvailable: 9 }}
      groupLabel={GROUPS.home}
      node={NODE}
      onExploreAround={vi.fn()}
      onFindPath={vi.fn()}
      onFocusOnMap={vi.fn()}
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

function statsRegion() {
  return screen.getByRole("region", { name: copy.character.stats.label });
}

function textsOf(elements: readonly HTMLElement[]) {
  return elements.map((element) => element.textContent);
}

describe("GraphNetworkCharacterDetails", () => {
  it("shows only the three counters, labelled by fixed terms, with no caption", () => {
    renderDetails();

    const cards = textsOf(within(statsRegion()).getAllByRole("listitem"));
    expect(cards).toEqual([
      `${copy.character.stats.pairsOnMap}2`,
      `${copy.character.stats.pairsAvailable}6`,
      `${copy.character.stats.relationsAvailable}9`,
    ]);
    expect(statsRegion().textContent).toBe(cards.join(""));
  });

  it("gives the counters one info button named by the popover title", () => {
    renderDetails();

    const name = copy.panel.statsAbout.title;
    expect(within(statsRegion()).getByRole("button")).toHaveAccessibleName(name);
  });

  it("defines the three counters by their fixed terms in the info popover", async () => {
    renderDetails();

    const dialog = await openStatsAbout();

    const { stats } = copy.character;
    expect(textsOf(within(dialog).getAllByRole("term"))).toEqual([
      stats.pairsOnMap,
      stats.pairsAvailable,
      stats.relationsAvailable,
    ]);
    expect(textsOf(within(dialog).getAllByRole("definition"))).toEqual([
      stats.explain.pairsOnMap,
      stats.explain.pairsAvailable,
      stats.explain.relationsAvailable,
    ]);
  });

  it("illustrates the counters with a brother who is also an enemy", async () => {
    renderDetails();

    const dialog = await openStatsAbout();

    const brother = translate.kin("sibling", { gender: "male" });
    expect(within(dialog).getByText(brother)).toBeInTheDocument();
    expect(within(dialog).getByText(copy.types.enemy_of)).toBeInTheDocument();
    expect(within(dialog).getByText(copy.character.stats.explain.example)).toBeInTheDocument();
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

  it("focuses the character on the map when asked", async () => {
    const onFocusOnMap = vi.fn();
    renderDetails({ onFocusOnMap });

    await userEvent.click(screen.getByRole("button", { name: copy.character.actions.focus }));

    expect(onFocusOnMap).toHaveBeenCalledOnce();
  });

  it("offers no map focus for a character that is not on the map", () => {
    renderDetails({ onFocusOnMap: null });

    expect(
      screen.queryByRole("button", { name: copy.character.actions.focus }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.character.actions.around })).toBeInTheDocument();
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
      `/characters/${NODE.id}?bookId=${BOOK_ID}`,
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

  it("ends the name of a pair that is off the map with the off-map note", () => {
    renderDetails();

    const pair = openPair(copy.types.enemy_of, CAST.sandor.displayName);
    expect(
      screen.getByRole("button", { name: `${pair}, ${copy.character.pairs.offMap}` }),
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
