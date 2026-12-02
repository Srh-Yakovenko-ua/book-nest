import type { CharacterGraphEdgeView } from "@app/shared";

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
import { toGraphPairSemanticsById } from "../../model/workspace/graph-person-semantics";
import { GraphPersonCenterRoute } from "./graph-person-center-route";

type RouteSetup = {
  edges?: readonly CharacterGraphEdgeView[];
  links?: readonly GraphPersonRouteLink[];
  onOpenCharacter?: (characterId: string) => void;
  onOpenConnection?: (connectionId: string) => void;
};

const personCopy = messages.relationships.workspace.panel.person;

const pairCopy = messages.relationships.workspace.pair;

const typeNames = messages.relationships.types;

const translateRoute = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.panel.person.route",
});

const NODE = {
  anna: makeRelationshipGraphNode({ id: "anna", name: "Anna" }),
  clara: makeRelationshipGraphNode({ id: "clara", name: "Clara" }),
  dmytro: makeRelationshipGraphNode({ id: "dmytro", name: "Dmytro" }),
  root: makeRelationshipGraphNode({ id: "root", name: "Rhaenyra" }),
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
  annaRoot: makeRelationshipGraphEdge({
    id: "edge-root-anna",
    source: NODE.root.id,
    target: NODE.anna.id,
    type: "guardian_of",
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
  it("lists every step by name from the selected character to the root", () => {
    renderRoute();

    const route = screen.getByRole("region", { name: personCopy.route.title });

    expect(within(route).getByRole("list")).toHaveTextContent(/Dmytro.*Clara.*Anna.*Rhaenyra/);
  });

  it.each([1, 2, 3])("counts %i steps in the badge", (count) => {
    renderRoute({ links: ROUTE_LINKS.slice(-count) });

    expect(screen.getByText(translateRoute("steps", { count }))).toBeInTheDocument();
  });

  it("marks only the root step as the centre of the map", () => {
    renderRoute();

    const rootStep = screen.getByRole("button", {
      name: translateRoute("selectRoot", { name: NODE.root.displayName }),
    });

    expect(within(rootStep).getByText(personCopy.root)).toBeInTheDocument();
    expect(screen.getAllByText(personCopy.root)).toHaveLength(1);
  });

  it("shows the selected character as the first step without a button", () => {
    renderRoute();

    expect(screen.getByText(NODE.dmytro.displayName)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: translateRoute("selectCharacter", { name: NODE.dmytro.displayName }),
      }),
    ).not.toBeInTheDocument();
  });

  it("opens an intermediate character from its step", async () => {
    const onOpenCharacter = vi.fn();
    renderRoute({ onOpenCharacter });

    await userEvent.click(
      screen.getByRole("button", {
        name: translateRoute("selectCharacter", { name: NODE.clara.displayName }),
      }),
    );

    expect(onOpenCharacter).toHaveBeenCalledExactlyOnceWith(NODE.clara.id);
  });

  it("opens the pair of a step from its relation chip", async () => {
    const onOpenConnection = vi.fn();
    renderRoute({ onOpenConnection });

    await userEvent.click(
      screen.getByRole("button", {
        name: translateRoute("openPair", {
          label: typeNames.mentor_of,
          source: NODE.clara.displayName,
          target: NODE.anna.displayName,
        }),
      }),
    );

    expect(onOpenConnection).toHaveBeenCalledExactlyOnceWith(PAIR.annaClara);
  });

  it("names a masked step with the hidden mark", () => {
    renderRoute({ edges: [EDGE.claraDmytro, MASKED_ANNA_CLARA, EDGE.annaRoot] });

    const maskedStep = screen.getByRole("button", {
      name: translateRoute("openPair", {
        label: pairCopy.masked,
        source: NODE.clara.displayName,
        target: NODE.anna.displayName,
      }),
    });

    expect(within(maskedStep).getByText(pairCopy.masked)).toBeInTheDocument();
  });

  it("never reveals the type of a masked step", () => {
    renderRoute({ edges: [EDGE.claraDmytro, MASKED_ANNA_CLARA, EDGE.annaRoot] });

    expect(screen.queryByText(typeNames.spouse_of)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: new RegExp(typeNames.spouse_of) }),
    ).not.toBeInTheDocument();
  });
});

function renderRoute({
  edges = [EDGE.claraDmytro, EDGE.annaClara, EDGE.annaRoot],
  links = ROUTE_LINKS,
  onOpenCharacter = vi.fn(),
  onOpenConnection = vi.fn(),
}: RouteSetup = {}) {
  const connections = toGraphConnections(edges);
  return renderWithProviders(
    <GraphPersonCenterRoute
      characters={CHARACTERS}
      links={links}
      onOpenCharacter={onOpenCharacter}
      onOpenConnection={onOpenConnection}
      semantics={toGraphPairSemanticsById({ connections, edges })}
    />,
  );
}
