import type { CharacterGraphEdgeView, Nullable } from "@app/shared";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphPersonRouteLink } from "../../model/workspace/graph-person-center-route";
import type { GraphPresentationCharacter } from "../../model/workspace/graph-workspace-presentation";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { toGraphConnectionId, toGraphConnections } from "../../model/workspace/graph-connections";
import { toGraphPersonRouteSteps } from "../../model/workspace/graph-person-center-route";
import { toGraphPairSemanticsById } from "../../model/workspace/graph-person-semantics";
import { GraphPersonCenterRoute } from "./graph-person-center-route";

type RouteSetup = {
  edges?: readonly CharacterGraphEdgeView[];
  links?: readonly GraphPersonRouteLink[];
  onFindPath?: () => void;
  onHoverCharacter?: (characterId: Nullable<string>) => void;
  onOpenCharacter?: (characterId: string) => void;
};

const personCopy = messages.relationships.workspace.panel.person;

const pairCopy = messages.relationships.workspace.pair;

const typeNames = messages.relationships.types;

const reverseNames = messages.relationships.reverseTypes;

const PATH_ORIGIN = { attribute: "data-graph-path-origin", details: "details" } as const;

const translateRoute = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.panel.person.route",
});

const translateKin = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.kinRoles",
});

const NODE = {
  anna: makeRelationshipGraphNode({ id: "anna", name: "Anna" }),
  clara: makeRelationshipGraphNode({ id: "clara", name: "Clara" }),
  dmytro: makeRelationshipGraphNode({ id: "dmytro", name: "Dmytro" }),
  root: makeRelationshipGraphNode({ gender: "female", id: "root", name: "Rhaenyra" }),
} as const;

const PAIR = {
  annaClara: toGraphConnectionId(NODE.anna.id, NODE.clara.id),
  annaRoot: toGraphConnectionId(NODE.anna.id, NODE.root.id),
  claraDmytro: toGraphConnectionId(NODE.clara.id, NODE.dmytro.id),
} as const;

const EDGE = {
  annaClara: makeRelationshipGraphEdge({
    category: "mentorship",
    id: "edge-anna-clara",
    source: NODE.anna.id,
    target: NODE.clara.id,
    type: "mentor_of",
  }),
  annaDistrustsRoot: makeRelationshipGraphEdge({
    category: "social",
    id: "edge-anna-distrusts-root",
    source: NODE.anna.id,
    target: NODE.root.id,
    type: "distrusts",
  }),
  annaParentOfRoot: makeRelationshipGraphEdge({
    id: "edge-anna-parent-of-root",
    source: NODE.anna.id,
    target: NODE.root.id,
    type: "biological_parent_of",
  }),
  annaRoot: makeRelationshipGraphEdge({
    id: "edge-root-anna",
    source: NODE.root.id,
    target: NODE.anna.id,
    type: "guardian_of",
  }),
  annaRootFriends: makeRelationshipGraphEdge({
    category: "social",
    directionality: "symmetric",
    id: "edge-root-anna-friends",
    source: NODE.root.id,
    target: NODE.anna.id,
    type: "friend_of",
  }),
  claraDmytro: makeRelationshipGraphEdge({
    id: "edge-dmytro-clara",
    source: NODE.dmytro.id,
    target: NODE.clara.id,
    type: "ward_of",
  }),
} as const;

const ROUTE_LINKS = [
  { connectionId: PAIR.claraDmytro, fromId: NODE.dmytro.id, toId: NODE.clara.id },
  { connectionId: PAIR.annaClara, fromId: NODE.clara.id, toId: NODE.anna.id },
  { connectionId: PAIR.annaRoot, fromId: NODE.anna.id, toId: NODE.root.id },
];

const DIRECT_LINKS = ROUTE_LINKS.slice(-1);

const CHARACTERS = new Map(
  [NODE.dmytro, NODE.clara, NODE.anna, NODE.root].map(
    (node): [string, GraphPresentationCharacter] => [
      node.id,
      {
        branchSize: 0,
        canCollapse: false,
        canExpand: false,
        hop: null,
        isRoot: node.id === NODE.root.id,
        node,
      },
    ],
  ),
);

const MASKED_ANNA_CLARA: CharacterGraphEdgeView = {
  ...EDGE.annaClara,
  category: "romantic",
  type: "spouse_of",
  typeHidden: true,
};

describe("GraphPersonCenterRoute", () => {
  it("titles the route and names the central character on its trigger", () => {
    renderRoute();

    expect(routeTrigger()).toHaveTextContent(personCopy.route.title);
    expect(routeTrigger()).toHaveTextContent(
      translateRoute("center", { name: NODE.root.displayName }),
    );
  });

  it("shows a direct route expanded", () => {
    renderRoute({ links: DIRECT_LINKS });

    expect(routeTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("list", { name: personCopy.route.title })).toBeInTheDocument();
  });

  it.each([2, 3])("keeps a route of %i links collapsed", (links) => {
    renderRoute({ links: ROUTE_LINKS.slice(-links) });

    expect(routeTrigger()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("list", { name: personCopy.route.title })).not.toBeInTheDocument();
  });

  it("expands a collapsed route from its title", async () => {
    renderRoute();

    await userEvent.click(routeTrigger());

    expect(routeTrigger()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("list", { name: personCopy.route.title })).toBeInTheDocument();
  });

  it("lists every step by name from the selected character to the root", async () => {
    const names = [NODE.dmytro, NODE.clara, NODE.anna, NODE.root].map((node) => node.displayName);
    renderRoute();

    const steps = await expandRoute();
    const shown = within(steps).getAllByText((content) => names.includes(content));

    expect(shown.map((name) => name.textContent)).toEqual(names);
  });

  it("captions only the first step as the selected character", async () => {
    renderRoute();

    const steps = await expandRoute();

    expect(routeStep(0)).toHaveTextContent(personCopy.route.selected);
    expect(within(steps).getAllByText(personCopy.route.selected)).toHaveLength(1);
  });

  it("shows the selected character without a button", async () => {
    renderRoute();

    const steps = await expandRoute();

    expect(within(steps).getByText(NODE.dmytro.displayName)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: translateRoute("selectCharacter", { name: NODE.dmytro.displayName }),
      }),
    ).not.toBeInTheDocument();
  });

  it("marks only the root step as the centre of the map", async () => {
    renderRoute();

    await expandRoute();
    const rootStep = screen.getByRole("button", {
      name: translateRoute("selectRoot", { name: NODE.root.displayName }),
    });

    expect(within(rootStep).getByText(personCopy.root)).toBeInTheDocument();
    expect(screen.getAllByText(personCopy.root)).toHaveLength(1);
  });

  it("opens an intermediate character from its step", async () => {
    const onOpenCharacter = vi.fn();
    renderRoute({ onOpenCharacter });

    await expandRoute();
    await userEvent.click(
      screen.getByRole("button", {
        name: translateRoute("selectCharacter", { name: NODE.clara.displayName }),
      }),
    );

    expect(onOpenCharacter).toHaveBeenCalledExactlyOnceWith(NODE.clara.id);
  });

  it("opens the root from its step", async () => {
    const onOpenCharacter = vi.fn();
    renderRoute({ onOpenCharacter });

    await expandRoute();
    await userEvent.click(
      screen.getByRole("button", {
        name: translateRoute("selectRoot", { name: NODE.root.displayName }),
      }),
    );

    expect(onOpenCharacter).toHaveBeenCalledExactlyOnceWith(NODE.root.id);
  });

  it("explains an intermediate row in a tooltip on hover", async () => {
    renderRoute();

    await expandRoute();
    await userEvent.hover(
      screen.getByRole("button", {
        name: translateRoute("selectCharacter", { name: NODE.clara.displayName }),
      }),
    );

    expect(await screen.findByRole("tooltip")).toHaveTextContent(personCopy.route.action.character);
  });

  it("explains the root row in a tooltip on hover", async () => {
    renderRoute({ links: DIRECT_LINKS });

    await userEvent.hover(
      screen.getByRole("button", {
        name: translateRoute("selectRoot", { name: NODE.root.displayName }),
      }),
    );

    expect(await screen.findByRole("tooltip")).toHaveTextContent(personCopy.route.action.root);
  });

  it("shows no tooltip over the selected row", async () => {
    renderRoute({ links: DIRECT_LINKS });

    await userEvent.hover(screen.getByText(NODE.anna.displayName));

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("points the map at a character while the mouse is over its row", async () => {
    const onHoverCharacter = vi.fn();
    renderRoute({ onHoverCharacter });

    await expandRoute();
    await userEvent.hover(
      screen.getByRole("button", {
        name: translateRoute("selectCharacter", { name: NODE.clara.displayName }),
      }),
    );

    expect(onHoverCharacter).toHaveBeenCalledExactlyOnceWith(NODE.clara.id);
  });

  it("clears the map pointer when the mouse leaves the row", async () => {
    const onHoverCharacter = vi.fn();
    renderRoute({ links: DIRECT_LINKS, onHoverCharacter });
    const rootRow = screen.getByRole("button", {
      name: translateRoute("selectRoot", { name: NODE.root.displayName }),
    });

    await userEvent.hover(rootRow);
    await userEvent.unhover(rootRow);

    expect(onHoverCharacter).toHaveBeenLastCalledWith(null);
  });

  it("points the map at a character while its row has keyboard focus", async () => {
    const onHoverCharacter = vi.fn();
    renderRoute({ links: DIRECT_LINKS, onHoverCharacter });
    const rootRow = screen.getByRole("button", {
      name: translateRoute("selectRoot", { name: NODE.root.displayName }),
    });

    await userEvent.tab();
    await userEvent.tab();

    expect(rootRow).toHaveFocus();
    expect(onHoverCharacter).toHaveBeenCalledExactlyOnceWith(NODE.root.id);
  });

  it("clears the map pointer when the row loses keyboard focus", async () => {
    const onHoverCharacter = vi.fn();
    renderRoute({ links: DIRECT_LINKS, onHoverCharacter });

    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();

    expect(onHoverCharacter).toHaveBeenLastCalledWith(null);
  });

  it("never points the map at the selected character", async () => {
    const onHoverCharacter = vi.fn();
    renderRoute({ links: DIRECT_LINKS, onHoverCharacter });

    await userEvent.hover(screen.getByText(NODE.anna.displayName));

    expect(onHoverCharacter).not.toHaveBeenCalled();
  });

  it("keeps the role chips out of the buttons", async () => {
    const roleChip = typeNames.mentor_of;
    renderRoute();

    const steps = await expandRoute();
    const buttons = screen.getAllByRole("button");

    expect(within(steps).getByText(roleChip)).toBeInTheDocument();
    expect(buttons.filter((button) => within(button).queryByText(roleChip))).toEqual([]);
    expect(
      screen.queryByRole("button", { name: (accessibleName) => accessibleName.includes(roleChip) }),
    ).not.toBeInTheDocument();
  });

  it("shows under a step the role of the next character towards it", async () => {
    renderRoute();

    await expandRoute();

    expect(within(routeStep(0)).getByText(typeNames.guardian_of)).toBeInTheDocument();
  });

  it("genders a kin role by the next character on the route", () => {
    const daughter = translateKin("child", { gender: "female" });
    renderRoute({ edges: [EDGE.annaParentOfRoot], links: DIRECT_LINKS });

    expect(within(routeStep(0)).getByText(daughter)).toBeInTheDocument();
  });

  it("shows a chip for every relationship on one link", () => {
    renderRoute({ edges: [EDGE.annaRoot, EDGE.annaRootFriends], links: DIRECT_LINKS });

    expect(within(routeStep(0)).getByText(typeNames.guardian_of)).toBeInTheDocument();
    expect(within(routeStep(0)).getByText(typeNames.friend_of)).toBeInTheDocument();
  });

  it("marks a masked link with the hidden chip", async () => {
    renderRoute({ edges: [EDGE.claraDmytro, MASKED_ANNA_CLARA, EDGE.annaRoot] });

    await expandRoute();

    expect(within(routeStep(1)).getByText(pairCopy.masked)).toBeInTheDocument();
  });

  it("never reveals the type of a masked link", async () => {
    renderRoute({ edges: [EDGE.claraDmytro, MASKED_ANNA_CLARA, EDGE.annaRoot] });

    await expandRoute();

    expect(
      screen.queryByText((content) => content.includes(typeNames.spouse_of)),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: (accessibleName) => accessibleName.includes(typeNames.spouse_of),
      }),
    ).not.toBeInTheDocument();
  });

  it("tells the role of the next character towards the previous one in a sentence", async () => {
    const sentence = translateRoute("role.typed", {
      role: typeNames.guardian_of.toLocaleLowerCase("uk"),
      source: NODE.dmytro.displayName,
      target: NODE.clara.displayName,
    });
    renderRoute();

    await expandRoute();

    expect(within(routeStep(0)).getByText(sentence)).toBeInTheDocument();
  });

  it("tells that the type of a masked link is hidden", async () => {
    const sentence = translateRoute("role.hidden", {
      source: NODE.clara.displayName,
      target: NODE.anna.displayName,
    });
    renderRoute({ edges: [EDGE.claraDmytro, MASKED_ANNA_CLARA, EDGE.annaRoot] });

    await expandRoute();

    expect(within(routeStep(1)).getByText(sentence)).toBeInTheDocument();
  });

  it("tells a one-way role without an inverse as the pair and its reverse label", () => {
    const sentence = translateRoute("role.pair", {
      label: reverseNames.distrusts,
      source: NODE.anna.displayName,
      target: NODE.root.displayName,
    });
    renderRoute({ edges: [EDGE.annaDistrustsRoot], links: DIRECT_LINKS });

    expect(within(routeStep(0)).getByText(sentence)).toBeInTheDocument();
  });

  it("opens the path search once from an expanded route", async () => {
    const onFindPath = vi.fn();
    renderRoute({ links: DIRECT_LINKS, onFindPath });

    await userEvent.click(screen.getByRole("button", { name: personCopy.route.openPathSearch }));

    expect(onFindPath).toHaveBeenCalledOnce();
  });

  it("leaves the path search out of a collapsed route", () => {
    renderRoute();

    expect(
      screen.queryByRole("button", { name: personCopy.route.openPathSearch }),
    ).not.toBeInTheDocument();
  });

  it("hands the path origin from the title to the path search once the route expands", async () => {
    renderRoute();

    expect(routeTrigger()).toHaveAttribute(PATH_ORIGIN.attribute, PATH_ORIGIN.details);

    await expandRoute();
    const pathSearch = screen.getByRole("button", { name: personCopy.route.openPathSearch });

    expect(routeTrigger()).not.toHaveAttribute(PATH_ORIGIN.attribute);
    expect(pathSearch).toHaveAttribute(PATH_ORIGIN.attribute, PATH_ORIGIN.details);
  });
});

async function expandRoute() {
  await userEvent.click(routeTrigger());
  return screen.getByRole("list", { name: personCopy.route.title });
}

function renderRoute({
  edges = [EDGE.claraDmytro, EDGE.annaClara, EDGE.annaRoot],
  links = ROUTE_LINKS,
  onFindPath = vi.fn(),
  onHoverCharacter,
  onOpenCharacter = vi.fn(),
}: RouteSetup = {}) {
  const connections = toGraphConnections(edges);
  const steps = toGraphPersonRouteSteps({
    characters: CHARACTERS,
    connections,
    edges,
    links,
    semantics: toGraphPairSemanticsById({ connections, edges }),
  });
  if (steps === null) throw new Error("the route fixture builds no steps");
  return renderWithProviders(
    <GraphPersonCenterRoute
      onFindPath={onFindPath}
      onHoverCharacter={onHoverCharacter}
      onOpenCharacter={onOpenCharacter}
      steps={steps}
    />,
  );
}

function routeStep(index: number) {
  const route = screen.getByRole("list", { name: personCopy.route.title });
  const step = within(route).getAllByRole("listitem")[index];
  if (step === undefined) throw new Error("the route has fewer steps than expected");
  return step;
}

function routeTrigger() {
  const route = screen.getByRole("region", { name: personCopy.route.title });
  return within(within(route).getByRole("heading", { level: 3 })).getByRole("button");
}
