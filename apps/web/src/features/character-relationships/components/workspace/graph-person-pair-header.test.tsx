import type { CharacterGraphEdgeView, CharacterGraphNodeView, Nullable } from "@app/shared";

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen } from "@/test-utils";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../../model/relationships.fixtures";
import { GraphPersonPairHeader } from "./graph-person-pair-header";

const translatePanel = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.panel",
});

const FIRST = makeRelationshipGraphNode({ gender: "male" });

const SECOND = makeRelationshipGraphNode({
  gender: "female",
  id: RELATIONSHIP_FIXTURE.ciri.id,
  name: RELATIONSHIP_FIXTURE.ciri.name,
});

const ROLE = { daughter: "Донька", father: "Батько" } as const;

const SIDE_NOTE = { regent: "Король-регент", sworn: "Названий батько" } as const;

const EDGE = {
  alsoFromFirst: makeRelationshipGraphEdge({
    category: "mentorship",
    id: "3d0f9a51-7c2e-4b8a-9f13-5e6d7c8b9a01",
    type: "mentor_of",
  }),
  fromFirst: makeRelationshipGraphEdge({ id: "3d0f9a51-7c2e-4b8a-9f13-5e6d7c8b9a02" }),
  fromSecond: makeRelationshipGraphEdge({
    id: "3d0f9a51-7c2e-4b8a-9f13-5e6d7c8b9a03",
    source: SECOND.id,
    target: FIRST.id,
    type: "ward_of",
  }),
  labelledParent: makeRelationshipGraphEdge({
    id: "3d0f9a51-7c2e-4b8a-9f13-5e6d7c8b9a07",
    sourceLabel: SIDE_NOTE.sworn,
    type: "biological_parent_of",
  }),
  masked: makeRelationshipGraphEdge({
    category: null,
    id: "3d0f9a51-7c2e-4b8a-9f13-5e6d7c8b9a04",
    source: SECOND.id,
    target: FIRST.id,
    type: null,
    typeHidden: true,
  }),
  maskedWithLabels: makeRelationshipGraphEdge({
    category: null,
    id: "3d0f9a51-7c2e-4b8a-9f13-5e6d7c8b9a08",
    sourceLabel: SIDE_NOTE.regent,
    targetLabel: SIDE_NOTE.sworn,
    type: null,
    typeHidden: true,
  }),
  parent: makeRelationshipGraphEdge({
    id: "3d0f9a51-7c2e-4b8a-9f13-5e6d7c8b9a09",
    type: "biological_parent_of",
  }),
  symmetric: makeRelationshipGraphEdge({
    category: "social",
    directionality: "symmetric",
    id: "3d0f9a51-7c2e-4b8a-9f13-5e6d7c8b9a05",
    type: "ally_of",
  }),
  symmetricWithLabel: makeRelationshipGraphEdge({
    category: "social",
    directionality: "symmetric",
    id: "3d0f9a51-7c2e-4b8a-9f13-5e6d7c8b9a10",
    sourceLabel: SIDE_NOTE.regent,
    type: "ally_of",
  }),
  unknownDirection: makeRelationshipGraphEdge({
    directionality: null,
    id: "3d0f9a51-7c2e-4b8a-9f13-5e6d7c8b9a06",
  }),
};

function connector() {
  return screen.getByText(markedBy("data-connector"));
}

function directionSentence(source: CharacterGraphNodeView, target: CharacterGraphNodeView) {
  return translatePanel("connection.direction", {
    source: source.displayName,
    target: target.displayName,
  });
}

function markedBy(attribute: string) {
  return (_: string, element: Nullable<Element>) => element?.hasAttribute(attribute) ?? false;
}

function renderHeader(edges: readonly CharacterGraphEdgeView[]) {
  renderWithProviders(<GraphPersonPairHeader edges={edges} first={FIRST} second={SECOND} />);
}

function sideNotes() {
  return textsOf(screen.queryAllByText(markedBy("data-pair-side-note")));
}

function sideRoles() {
  return textsOf(screen.queryAllByText(markedBy("data-pair-side-role")));
}

function textsOf(elements: readonly HTMLElement[]) {
  return elements.map((element) => element.textContent);
}

describe("GraphPersonPairHeader", () => {
  it("names the pair in display order and shows each full name once", () => {
    renderHeader([EDGE.fromSecond, EDGE.masked]);

    expect(
      screen.getByRole("heading", {
        level: 3,
        name: translatePanel("connection.title", { source: FIRST.name, target: SECOND.name }),
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(FIRST.name)).toHaveLength(1);
    expect(screen.getAllByText(SECOND.name)).toHaveLength(1);
  });

  it("names its focus target after the pair, so a screen reader announces where focus landed", () => {
    renderHeader([EDGE.fromSecond]);

    expect(
      screen.getByRole("group", {
        name: translatePanel("connection.title", { source: FIRST.name, target: SECOND.name }),
      }),
    ).toHaveAttribute("tabindex", "-1");
  });

  it("tells only screen readers the direction, from the edge source to its target", () => {
    renderHeader([EDGE.fromSecond]);

    expect(screen.getByText(directionSentence(SECOND, FIRST))).toHaveClass("sr-only");
    expect(screen.queryByText(directionSentence(FIRST, SECOND))).not.toBeInTheDocument();
  });

  it.each([
    { edges: [EDGE.fromFirst], expected: "forward", label: "an edge from the first person" },
    { edges: [EDGE.fromSecond], expected: "backward", label: "an edge from the second person" },
    { edges: [EDGE.symmetric], expected: "symmetric", label: "a mutual edge" },
    { edges: [EDGE.masked], expected: "neutral", label: "an edge of a hidden type" },
    { edges: [EDGE.unknownDirection], expected: "neutral", label: "an edge of unknown direction" },
    { edges: [EDGE.fromFirst, EDGE.alsoFromFirst], expected: "forward", label: "edges that agree" },
    { edges: [EDGE.fromFirst, EDGE.fromSecond], expected: "neutral", label: "opposite edges" },
    { edges: [EDGE.fromFirst, EDGE.symmetric], expected: "neutral", label: "mixed edges" },
  ])("draws a $expected connector for $label", ({ edges, expected }) => {
    renderHeader(edges);

    expect(connector()).toHaveAttribute("data-connector", expected);
  });

  it("says no direction for a mutual pair", () => {
    renderHeader([EDGE.symmetric]);

    expect(screen.queryByText(directionSentence(FIRST, SECOND))).not.toBeInTheDocument();
    expect(screen.queryByText(directionSentence(SECOND, FIRST))).not.toBeInTheDocument();
  });

  it("keeps the direction of a masked pair unsaid", () => {
    renderHeader([EDGE.masked]);

    expect(screen.queryByText(directionSentence(SECOND, FIRST))).not.toBeInTheDocument();
    expect(screen.queryByText(directionSentence(FIRST, SECOND))).not.toBeInTheDocument();
  });

  it("leaves the relation type and category out from under the avatars", () => {
    renderHeader([EDGE.parent]);

    expect(
      screen.queryByText(messages.relationships.types.biological_parent_of),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(messages.relationships.kinship.blood)).not.toBeInTheDocument();
    expect(screen.queryByText(messages.relationships.categories.family)).not.toBeInTheDocument();
  });
});

describe("GraphPersonPairHeader side roles", () => {
  it("shows each side's role under its name for a single directed relationship", () => {
    renderHeader([EDGE.parent]);

    expect(sideRoles()).toEqual([ROLE.father, ROLE.daughter]);
  });

  it("tells screen readers each name with its role", () => {
    renderHeader([EDGE.parent]);

    expect(textsOf(screen.getAllByRole("term"))).toEqual([FIRST.name, SECOND.name]);
    expect(textsOf(screen.getAllByRole("definition"))).toEqual([ROLE.father, ROLE.daughter]);
  });

  it("adds a side's own label as a note after its role", () => {
    renderHeader([EDGE.labelledParent]);

    expect(sideNotes()).toEqual([SIDE_NOTE.sworn]);
    expect(textsOf(screen.getAllByRole("definition"))).toEqual([
      ROLE.father,
      SIDE_NOTE.sworn,
      ROLE.daughter,
    ]);
  });

  it("shows a note without a role for a mutual relationship with a label", () => {
    renderHeader([EDGE.symmetricWithLabel]);

    expect(sideRoles()).toEqual([]);
    expect(sideNotes()).toEqual([SIDE_NOTE.regent]);
    expect(textsOf(screen.getAllByRole("term"))).toEqual([FIRST.name]);
  });

  it.each([
    { edges: [EDGE.parent, EDGE.fromFirst], label: "two relationships" },
    { edges: [EDGE.symmetric], label: "a mutual relationship without labels" },
    { edges: [EDGE.maskedWithLabels], label: "a hidden type, even with labels" },
  ])("leaves roles, notes and their list out for $label", ({ edges }) => {
    renderHeader(edges);

    expect(sideRoles()).toEqual([]);
    expect(sideNotes()).toEqual([]);
    expect(screen.queryByRole("term")).not.toBeInTheDocument();
  });
});
