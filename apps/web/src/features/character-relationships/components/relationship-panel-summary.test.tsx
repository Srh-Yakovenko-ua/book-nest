import type { SafeRelationshipEdgeView } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { RelationshipPanelParticipants } from "./relationship-panel-summary";

import {
  makeMaskedRelationshipEdge,
  makeRelationshipEdge,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipPanelSummary } from "./relationship-panel-summary";

type SummarySetup = {
  onReveal?: () => void;
  participants?: RelationshipPanelParticipants;
  relationship: SafeRelationshipEdgeView;
};

const copy = messages.relationships;

const { ciri, geralt } = RELATIONSHIP_FIXTURE;

const EXPECTED = {
  child: "Дитина",
  daughter: "Донька",
  daughterAndFather: "Донька та батько",
  enemies: "Вороги",
  father: "Батько",
  fatherAndDaughter: "Батько та донька",
  guardian: "Опікун",
  parent: "Батько чи мати",
  parentAndChild: "Батько чи мати та дитина",
  ward: "Підопічний",
} as const;

const USER_LABEL = {
  source: "Названий батько",
  target: "Дитя Несподіванки",
} as const;

const PARENT_EDGE = makeRelationshipEdge({ type: "biological_parent_of" });

function renderSummary({ onReveal = vi.fn(), participants, relationship }: SummarySetup) {
  return renderWithProviders(
    <RelationshipPanelSummary
      isRevealPending={false}
      onReveal={onReveal}
      participants={participants}
      relationship={relationship}
    />,
  );
}

function textsOf(elements: readonly HTMLElement[]) {
  return elements.map((element) => element.textContent);
}

describe("RelationshipPanelSummary visible type", () => {
  it("titles a directed pair in reading form with its category as secondary text", () => {
    renderSummary({
      participants: {
        first: { gender: "male", id: geralt.id },
        second: { gender: "female", id: ciri.id },
      },
      relationship: PARENT_EDGE,
    });

    expect(
      screen.getByRole("heading", { level: 3, name: EXPECTED.fatherAndDaughter }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.categories.family)).toBeInTheDocument();
  });

  it("binds each role to its participant in the order the map shows them", () => {
    renderSummary({
      participants: {
        first: { gender: "female", id: ciri.id },
        second: { gender: "male", id: geralt.id },
      },
      relationship: PARENT_EDGE,
    });

    expect(
      screen.getByRole("heading", { level: 3, name: EXPECTED.daughterAndFather }),
    ).toBeInTheDocument();
    expect(textsOf(screen.getAllByRole("term"))).toEqual([ciri.name, geralt.name]);
    expect(textsOf(screen.getAllByRole("definition"))).toEqual([
      EXPECTED.daughter,
      EXPECTED.father,
    ]);
  });

  it("puts the source first with neutral roles when the map gives no participants", () => {
    renderSummary({ relationship: PARENT_EDGE });

    expect(
      screen.getByRole("heading", { level: 3, name: EXPECTED.parentAndChild }),
    ).toBeInTheDocument();
    expect(textsOf(screen.getAllByRole("term"))).toEqual([geralt.name, ciri.name]);
    expect(textsOf(screen.getAllByRole("definition"))).toEqual([EXPECTED.parent, EXPECTED.child]);
  });

  it("shows no direction, canon or separate type chip for a directed canonical pair", () => {
    renderSummary({ relationship: PARENT_EDGE });

    expect(screen.queryByText(copy.directionality.directed)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.card.canonical)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.types.biological_parent_of)).not.toBeInTheDocument();
  });

  it("titles a mutual pair once, without role rows or a mutual chip", () => {
    renderSummary({
      relationship: makeRelationshipEdge({
        category: "conflict",
        directionality: "symmetric",
        type: "enemy_of",
      }),
    });

    expect(screen.getByRole("heading", { level: 3, name: EXPECTED.enemies })).toBeInTheDocument();
    expect(screen.getByText(copy.categories.conflict)).toBeInTheDocument();
    expect(screen.queryByText(copy.directionality.symmetric)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.types.enemy_of)).not.toBeInTheDocument();
    expect(screen.queryByRole("term")).not.toBeInTheDocument();
  });

  it("shows a user label beside its own participant and drops one that repeats the role", () => {
    renderSummary({
      relationship: makeRelationshipEdge({
        sourceLabel: USER_LABEL.source,
        targetLabel: EXPECTED.ward.toLocaleLowerCase(),
      }),
    });

    expect(textsOf(screen.getAllByRole("term"))).toEqual([geralt.name, ciri.name]);
    expect(textsOf(screen.getAllByRole("definition"))).toEqual([
      EXPECTED.guardian,
      USER_LABEL.source,
      EXPECTED.ward,
    ]);
  });
});

describe("RelationshipPanelSummary hidden type", () => {
  it("shows only the spoiler gate, without category, roles, names or labels", () => {
    renderSummary({
      relationship: makeMaskedRelationshipEdge({
        sourceLabel: USER_LABEL.source,
        targetLabel: USER_LABEL.target,
      }),
    });

    expect(screen.getByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.details.type.reveal })).toBeInTheDocument();
    expect(screen.queryByText(copy.categories.family)).not.toBeInTheDocument();
    expect(screen.queryByRole("term")).not.toBeInTheDocument();
    expect(screen.queryByText(geralt.name)).not.toBeInTheDocument();
    expect(screen.queryByText(USER_LABEL.source)).not.toBeInTheDocument();
    expect(screen.queryByText(USER_LABEL.target)).not.toBeInTheDocument();
  });

  it("asks for the type reveal from the spoiler gate", async () => {
    const onReveal = vi.fn();
    renderSummary({ onReveal, relationship: makeMaskedRelationshipEdge() });

    await userEvent.click(screen.getByRole("button", { name: copy.details.type.reveal }));

    expect(onReveal).toHaveBeenCalledOnce();
  });
});
