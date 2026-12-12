import type { CharacterGraphNodeView, RelationshipType } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  within,
} from "@/test-utils";

import type { GraphNeighborGroupId } from "../../model/workspace/graph-neighbor-group-config";
import type {
  GraphNeighborRole,
  GraphNeighborTypedRole,
} from "../../model/workspace/graph-neighbor-role";
import type { GraphPersonNearestItem } from "./graph-person-character-details";

import {
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { GraphPersonCharacterDetails } from "./graph-person-character-details";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

type DetailsProps = Partial<ComponentProps<typeof GraphPersonCharacterDetails>>;

const copy = {
  character: messages.relationships.workspace.panel.character,
  common: messages.common,
  groups: messages.relationships.workspace.neighborGroups,
  importance: messages.characters.importance,
  kin: messages.relationships.kinRoles,
  pair: messages.relationships.workspace.pair,
  person: messages.relationships.workspace.panel.person,
  reverse: messages.relationships.reverseTypes,
  statsAbout: messages.relationships.workspace.panel.statsAbout,
  types: messages.relationships.types,
};

const translate = {
  kin: createTranslator({ locale: "uk", messages, namespace: "relationships.kinRoles" }),
  panel: createTranslator({ locale: "uk", messages, namespace: "relationships.workspace.panel" }),
};

const CAST = {
  child: makeRelationshipGraphNode({ id: "child", name: "Viserys" }),
  godmother: makeRelationshipGraphNode({ gender: "female", id: "godmother", name: "Rhaenys" }),
  halfBrother: makeRelationshipGraphNode({ gender: "male", id: "half-brother", name: "Aegon" }),
  mother: makeRelationshipGraphNode({ gender: "female", id: "mother", name: "Aemma" }),
  selected: makeRelationshipGraphNode({ importance: "central" }),
  son: makeRelationshipGraphNode({ gender: "male", id: "son", name: "Jacaerys" }),
  suspect: makeRelationshipGraphNode({ id: "suspect", name: "Larys" }),
};

const ROLES = {
  ally: roleOf({
    category: "social",
    direction: "symmetric",
    edgeId: "edge-ally",
    type: "ally_of",
  }),
  child: roleOf({ edgeId: "edge-child", type: "biological_child_of" }),
  distrusted: roleOf({
    category: "social",
    direction: "selectedToOther",
    edgeId: "edge-distrust",
    type: "distrusts",
  }),
  enemy: roleOf({
    category: "conflict",
    direction: "symmetric",
    edgeId: "edge-enemy",
    type: "enemy_of",
  }),
  halfSibling: roleOf({ direction: "symmetric", edgeId: "edge-half", type: "half_sibling_of" }),
  hidden: { edgeId: "edge-hidden", kind: "hidden" },
  parent: roleOf({ edgeId: "edge-parent", type: "biological_parent_of" }),
} satisfies Record<string, GraphNeighborRole>;

const NEAREST = [
  nearestOf(CAST.halfBrother, [ROLES.halfSibling, ROLES.enemy]),
  nearestOf(CAST.mother, [ROLES.parent]),
];

const ROOT: DetailsProps = { hop: 0, isRoot: true, onFindPath: null, onMakeCenter: null };

const IDENTITY_BAR = {
  hidden: "[data-graph-person-identity-bar].invisible span",
  shown: "[data-graph-person-identity-bar]:not(.invisible) span",
} as const;

const viewport = mockIntersectionObserver();

function actionsBetweenStatsAndList() {
  const stats = statsRegion();
  const list = screen.getByRole("heading", { level: 3, name: copy.groups.titles.direct });
  return screen
    .getAllByRole("button")
    .filter(
      (button) =>
        stats.compareDocumentPosition(button) === Node.DOCUMENT_POSITION_FOLLOWING &&
        list.compareDocumentPosition(button) === Node.DOCUMENT_POSITION_PRECEDING,
    )
    .map((button) => button.textContent);
}

function collapsedBranch() {
  return screen.getByRole("region", { name: copy.character.collapsedTitle });
}

function detailsElement(overrides: DetailsProps = {}) {
  return (
    <GraphPersonCharacterDetails
      bookId={RELATIONSHIP_FIXTURE.book.id}
      branch={null}
      emptyReason="noConnections"
      hop={2}
      isPartial={false}
      isRoot={false}
      nearest={NEAREST}
      node={CAST.selected}
      onFindPath={vi.fn()}
      onMakeCenter={vi.fn()}
      onOpenConnection={vi.fn()}
      {...overrides}
    />
  );
}

function nearestOf(
  other: CharacterGraphNodeView,
  roles: readonly GraphNeighborRole[],
  visibleTypes: RelationshipType[] = [],
): GraphPersonNearestItem {
  return {
    connectionId: `connection-${other.id}`,
    other,
    roles,
    semantics: {
      direction: { kind: "symmetric" },
      maskedCount: 0,
      relationshipCount: roles.length,
      singleEdge: null,
      tone: "family",
      visibleTypes,
    },
  };
}

function openPair(label: string, other: CharacterGraphNodeView) {
  return translate.panel("person.openPair", { label, name: other.displayName });
}

async function openStatsAbout(name: string) {
  await userEvent.click(within(statsRegion()).getByRole("button", { name }));
  return screen.findByRole("dialog", { name });
}

function renderDetails(overrides: DetailsProps = {}) {
  return renderWithProviders(detailsElement(overrides));
}

function renderDetailsInPanel(overrides: DetailsProps = {}) {
  return renderWithProviders(<div data-graph-panel-body>{detailsElement(overrides)}</div>);
}

function roleOf(
  role: Partial<GraphNeighborTypedRole> & Pick<GraphNeighborTypedRole, "edgeId" | "type">,
): GraphNeighborTypedRole {
  return {
    category: "family",
    direction: "otherToSelected",
    kind: "visible",
    manualLabel: null,
    ...role,
  };
}

function rowIn(groupId: GraphNeighborGroupId, name: string) {
  const group = screen.getByRole("list", { name: copy.groups.groups[groupId] });
  return within(group).getByRole("button", { name: (label) => label.includes(name) });
}

function statsRegion() {
  return screen.getByRole("region", { name: copy.person.stats.label });
}

describe("GraphPersonCharacterDetails", () => {
  it("titles the panel with the character name", () => {
    renderDetails();

    expect(
      screen.getByRole("heading", { level: 3, name: CAST.selected.displayName }),
    ).toBeInTheDocument();
  });

  it("badges the map center instead of telling how it links to the center", () => {
    renderDetails(ROOT);

    expect(screen.getByText(copy.person.root)).toBeInTheDocument();
    expect(screen.queryByText(copy.person.centerLink.direct)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.person.centerLink.indirect)).not.toBeInTheDocument();
  });

  it.each([
    { hop: 1, line: copy.person.centerLink.direct },
    { hop: 2, line: copy.person.centerLink.indirect },
    { hop: 3, line: copy.person.centerLink.indirect },
  ])(
    "tells a character at hop $hop how it links to the center instead of the center badge",
    ({ hop, line }) => {
      renderDetails({ hop });

      expect(screen.getByText(line)).toBeInTheDocument();
      expect(screen.queryByText(copy.person.root)).not.toBeInTheDocument();
    },
  );

  it("shows the compact name bar once the header scrolls out of the panel", () => {
    renderDetailsInPanel();

    expect(
      screen.getByText(CAST.selected.displayName, { selector: IDENTITY_BAR.shown }),
    ).toBeInTheDocument();
  });

  it("hides the compact name bar again once the header is back in the panel", () => {
    renderDetailsInPanel();

    viewport.enterViewport();

    expect(
      screen.getByText(CAST.selected.displayName, { selector: IDENTITY_BAR.hidden }),
    ).toBeInTheDocument();
  });

  it("keeps the compact name bar hidden outside a scrolling panel", () => {
    renderDetails();

    expect(
      screen.getByText(CAST.selected.displayName, { selector: IDENTITY_BAR.hidden }),
    ).toBeInTheDocument();
  });

  it.each([
    { badges: 1, importance: "central" },
    { badges: 0, importance: "not_specified" },
  ] as const)("shows $badges importance badge for $importance", ({ badges, importance }) => {
    renderDetails({ node: makeRelationshipGraphNode({ importance }) });

    const label = translate.panel("person.importance", { label: copy.importance[importance] });
    expect(screen.queryAllByText(label)).toHaveLength(badges);
  });

  it.each([
    { badges: 1, isFavorite: true },
    { badges: 0, isFavorite: false },
  ])("shows $badges favorite badge when the favorite flag is $isFavorite", (example) => {
    renderDetails({ node: makeRelationshipGraphNode({ isFavorite: example.isFavorite }) });

    expect(screen.queryAllByText(copy.character.favorite)).toHaveLength(example.badges);
  });

  it("links to the character profile in a new tab", () => {
    renderDetails();

    const link = screen.getByRole("link", {
      name: (name) =>
        name.includes(copy.person.viewProfile) && name.includes(copy.common.opensInNewTab),
    });
    const href = `/characters/${CAST.selected.id}?tab=books&bookId=${RELATIONSHIP_FIXTURE.book.id}`;
    expect(link).toHaveAttribute("href", href);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("counts distinct connected characters and their distinct relationships", () => {
    renderDetails();

    const cards = within(statsRegion()).getAllByRole("listitem");
    expect(cards.map((card) => card.textContent)).toEqual([
      `${copy.person.stats.connected}2`,
      `${copy.person.stats.relationships}3`,
    ]);
  });

  it.each([
    { isPartial: false, name: copy.statsAbout.title },
    { isPartial: true, name: copy.statsAbout.partialTitle },
  ])("gives the counters one info button named $name", ({ isPartial, name }) => {
    renderDetails({ isPartial });

    expect(within(statsRegion()).getByRole("button")).toHaveAccessibleName(name);
  });

  it("defines both counters in the info popover", async () => {
    renderDetails();

    const dialog = await openStatsAbout(copy.statsAbout.title);

    expect(
      within(dialog)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual([copy.person.stats.connected, copy.person.stats.relationships]);
    expect(
      within(dialog)
        .getAllByRole("definition")
        .map((text) => text.textContent),
    ).toEqual([copy.person.stats.explain.connected, copy.person.stats.explain.relationships]);
  });

  it("illustrates the counters with a brother who is also an enemy", async () => {
    renderDetails();

    const dialog = await openStatsAbout(copy.statsAbout.title);

    const brother = translate.kin("sibling", { gender: "male" });
    expect(within(dialog).getByText(brother)).toBeInTheDocument();
    expect(within(dialog).getByText(copy.types.enemy_of)).toBeInTheDocument();
    expect(within(dialog).getByText(copy.person.stats.explain.example)).toBeInTheDocument();
  });

  it("warns under the plain popover title that a partial map counts what it shows", async () => {
    renderDetails({ isPartial: true });

    const dialog = await openStatsAbout(copy.statsAbout.partialTitle);

    expect(within(dialog).getByText(copy.statsAbout.title)).toBeInTheDocument();
    expect(within(dialog).getByText(copy.person.stats.partial)).toBeInTheDocument();
  });

  it("leaves the partial warning out of the info popover on a complete map", async () => {
    renderDetails();

    await openStatsAbout(copy.statsAbout.title);

    expect(screen.queryByText(copy.person.stats.partial)).not.toBeInTheDocument();
  });

  it("offers the map center no action and no button between the counters and the list", () => {
    renderDetails(ROOT);

    expect(screen.queryByRole("button", { name: copy.person.makeCenter })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.person.pathTo })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.person.findPath })).not.toBeInTheDocument();
    expect(actionsBetweenStatsAndList()).toEqual([]);
  });

  it("offers a non-center character the center action followed by the path action", () => {
    renderDetails();

    expect(actionsBetweenStatsAndList()).toEqual([copy.person.makeCenter, copy.person.pathTo]);
  });

  it.each([
    { action: copy.person.makeCenter, callback: "onMakeCenter" },
    { action: copy.person.pathTo, callback: "onFindPath" },
  ] as const)("calls $callback from the $action button", async ({ action, callback }) => {
    const callbacks = { onFindPath: vi.fn(), onMakeCenter: vi.fn() };
    renderDetails(callbacks);

    await userEvent.click(screen.getByRole("button", { name: action }));

    expect(callbacks[callback]).toHaveBeenCalledOnce();
  });

  it("files a row under the open group trigger of the direct connections list", () => {
    renderDetails({ nearest: [nearestOf(CAST.mother, [ROLES.parent])] });

    const title = copy.groups.titles.direct;
    expect(screen.getByRole("heading", { level: 3, name: title })).toBeInTheDocument();
    const trigger = screen.getByRole("button", {
      name: (name) => name.startsWith(copy.groups.groups.parents),
    });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(rowIn("parents", CAST.mother.displayName)).toBeInTheDocument();
  });

  it("opens the clicked connection by its id", async () => {
    const onOpenConnection = vi.fn();
    renderDetails({ onOpenConnection });

    await userEvent.click(rowIn("parents", CAST.mother.displayName));

    expect(onOpenConnection).toHaveBeenCalledExactlyOnceWith("connection-mother");
  });

  it("names a child by the child role instead of the stored parent type", () => {
    renderDetails({ nearest: [nearestOf(CAST.child, [ROLES.child], ["biological_parent_of"])] });

    const child = translate.kin("child", { gender: "other" });
    const row = rowIn("children", CAST.child.displayName);
    expect(row).toHaveAccessibleName(openPair(child, CAST.child));
    expect(within(row).getByText(child)).toBeInTheDocument();
  });

  it.each([
    { group: "children", label: "Firstborn", other: CAST.child, role: ROLES.child },
    { group: "parents", label: "Godmother", other: CAST.godmother, role: ROLES.parent },
  ] as const)("keeps the manual label $label instead of the role name", (example) => {
    const { group, label, other, role } = example;
    renderDetails({ nearest: [nearestOf(other, [{ ...role, manualLabel: label }])] });

    const row = rowIn(group, other.displayName);
    expect(row).toHaveAccessibleName(openPair(label, other));
    expect(within(row).getByText(label)).toBeInTheDocument();
  });

  it.each([
    { gender: "female", group: "parents", kin: "parent", other: CAST.mother, role: ROLES.parent },
    { gender: "male", group: "children", kin: "child", other: CAST.son, role: ROLES.child },
  ] as const)("names a $gender $kin by the gendered kin role", (example) => {
    const { gender, group, kin, other, role } = example;
    renderDetails({ nearest: [nearestOf(other, [role])] });

    const label = translate.kin(kin, { gender });
    const row = rowIn(group, other.displayName);
    expect(row).toHaveAccessibleName(openPair(label, other));
    expect(within(row).getByText(label)).toBeInTheDocument();
  });

  it("shows a half brother who is also an enemy as two chips and the shared parent hint", () => {
    renderDetails({ nearest: [nearestOf(CAST.halfBrother, [ROLES.halfSibling, ROLES.enemy])] });

    const brother = translate.kin("halfSibling", { gender: "male" });
    const row = rowIn("siblings", CAST.halfBrother.displayName);
    expect(within(row).getByText(brother)).toBeInTheDocument();
    expect(within(row).getByText(copy.types.enemy_of)).toBeInTheDocument();
    expect(within(row).getByText(copy.kin.halfSiblingHint)).toBeInTheDocument();
  });

  it("lists a half brother who is also an enemy under both siblings and conflicts", () => {
    renderDetails({ nearest: [nearestOf(CAST.halfBrother, [ROLES.halfSibling, ROLES.enemy])] });

    expect(rowIn("siblings", CAST.halfBrother.displayName)).toBeInTheDocument();
    expect(rowIn("conflict", CAST.halfBrother.displayName)).toBeInTheDocument();
  });

  it("lists a hidden role after the visible ones as masked", () => {
    renderDetails({ nearest: [nearestOf(CAST.mother, [ROLES.hidden, ROLES.parent])] });

    const mother = translate.kin("parent", { gender: "female" });
    const spoken = [mother, copy.pair.masked].join(copy.kin.listSeparator);
    const row = rowIn("parents", CAST.mother.displayName);
    expect(row).toHaveAccessibleName(openPair(spoken, CAST.mother));
    expect(within(row).getByText(copy.pair.masked)).toBeInTheDocument();
  });

  it("names a character the selected one distrusts by the reverse role of the type", () => {
    renderDetails({ nearest: [nearestOf(CAST.suspect, [ROLES.distrusted])] });

    const row = rowIn("social", CAST.suspect.displayName);
    expect(row).toHaveAccessibleName(openPair(copy.reverse.distrusts, CAST.suspect));
    expect(within(row).getByText(copy.reverse.distrusts)).toBeInTheDocument();
  });

  it("shows a distrusted ally as a reverse role chip and an ally chip", () => {
    renderDetails({ nearest: [nearestOf(CAST.suspect, [ROLES.distrusted, ROLES.ally])] });

    const spoken = [copy.types.ally_of, copy.reverse.distrusts].join(copy.kin.listSeparator);
    const row = rowIn("social", CAST.suspect.displayName);
    expect(row).toHaveAccessibleName(openPair(spoken, CAST.suspect));
    expect(within(row).getByText(copy.types.ally_of)).toBeInTheDocument();
    expect(within(row).getByText(copy.reverse.distrusts)).toBeInTheDocument();
  });

  it.each([
    { count: 4, lines: 1 },
    { count: 0, lines: 0 },
  ])("shows $lines hidden count line on a collapsed branch hiding $count", ({ count, lines }) => {
    renderDetails({ branch: { count, expanded: false, onToggle: vi.fn() } });

    const hidden = translate.panel("character.collapsedHidden", { count });
    expect(within(collapsedBranch()).queryAllByText(hidden)).toHaveLength(lines);
  });

  it("explains that characters reached through other open branches stay on the map", () => {
    renderDetails({ branch: { count: 4, expanded: false, onToggle: vi.fn() } });

    expect(within(collapsedBranch()).getByText(copy.character.branchNote)).toBeInTheDocument();
  });

  it.each([
    { action: copy.character.expand, count: 4, expanded: false },
    { action: copy.character.expand, count: 0, expanded: false },
    { action: copy.character.collapse, count: 3, expanded: true },
  ])("toggles the branch with $action at expanded $expanded, count $count", async (branch) => {
    const onToggle = vi.fn();
    renderDetails({ branch: { count: branch.count, expanded: branch.expanded, onToggle } });

    await userEvent.click(screen.getByRole("button", { name: branch.action }));

    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("offers no collapse action on a collapsed branch", () => {
    renderDetails({ branch: { count: 4, expanded: false, onToggle: vi.fn() } });

    const { collapse } = copy.character;
    expect(screen.queryByRole("button", { name: collapse })).not.toBeInTheDocument();
  });

  it("shows no collapsed branch block on an expanded branch", () => {
    renderDetails({ branch: { count: 3, expanded: true, onToggle: vi.fn() } });

    expect(
      screen.queryByRole("region", { name: copy.character.collapsedTitle }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { after: copy.character.expand, before: copy.character.collapse, expanded: true },
    { after: copy.character.collapse, before: copy.character.expand, expanded: false },
  ])(
    "keeps focus on the branch action when its label flips from $before to $after",
    async ({ after, before, expanded }) => {
      const branch = { count: 3, expanded, onToggle: vi.fn() };
      const view = renderDetails({ branch });
      const action = screen.getByRole("button", { name: before });

      await userEvent.click(action);
      view.rerender(detailsElement({ branch: { ...branch, expanded: !expanded } }));

      expect(screen.getByRole("button", { name: after })).toBe(action);
      expect(action).toHaveFocus();
    },
  );

  it("offers no branch action on a character without a branch", () => {
    renderDetails({ branch: null });

    const { collapse, expand } = copy.character;
    expect(screen.queryByRole("button", { name: expand })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: collapse })).not.toBeInTheDocument();
  });
});
