import type { Nullable, SafeRelationshipEdgeView } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { RelationshipPanelShownState } from "./relationship-panel-book-record";
import type { RelationshipPanelParticipants } from "./relationship-panel-summary";

import {
  makeMaskedRelationshipEdge,
  makeRelationshipEdge,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { RelationshipPanelSummary } from "./relationship-panel-summary";

type SummarySetup = {
  currentState?: Nullable<RelationshipPanelShownState>;
  onHide?: () => void;
  onReveal?: () => void;
  participants?: RelationshipPanelParticipants;
  relationship: SafeRelationshipEdgeView;
  stateLabel?: string;
};

const copy = messages.relationships;

const { ciri, geralt } = RELATIONSHIP_FIXTURE;

const EXPECTED = {
  daughterAndFather: "Донька та батько",
  enemies: "Вороги",
  fatherAndDaughter: "Батько та донька",
  guardian: "Опікун",
  guardianAndWard: "Опікун і підопічна",
  parentAndChild: "Батько чи мати та дитина",
} as const;

const ENDED: RelationshipPanelShownState = { status: "ended" };

const USER_LABEL = {
  source: "Названий батько",
  target: "Дитя Несподіванки",
} as const;

const PARENT_EDGE = makeRelationshipEdge({ type: "biological_parent_of" });

function isStatePlacedAt(placement: "cardFooter" | "standalone") {
  return (_: string, element: Nullable<Element>) =>
    element?.getAttribute("data-relationship-current-state") === placement;
}

function isSummaryCard(_: string, element: Nullable<Element>) {
  return element?.hasAttribute("data-relationship-summary") ?? false;
}

function renderSummary({
  currentState = null,
  onHide,
  onReveal = vi.fn(),
  participants,
  relationship,
  stateLabel = copy.details.state,
}: SummarySetup) {
  return renderWithProviders(
    <RelationshipPanelSummary
      currentState={currentState}
      isRevealPending={false}
      onHide={onHide}
      onReveal={onReveal}
      participants={participants}
      relationship={relationship}
      stateLabel={stateLabel}
    />,
  );
}

describe("RelationshipPanelSummary visible type", () => {
  it("titles a directed pair in reading form with its kinship as secondary text", () => {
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
    expect(screen.getByText(copy.kinship.blood)).toBeInTheDocument();
    expect(screen.queryByText(copy.categories.family)).not.toBeInTheDocument();
  });

  it("titles the pair in the order the map shows its participants", () => {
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
  });

  it("puts the source first in neutral wording when the map gives no participants", () => {
    renderSummary({ relationship: PARENT_EDGE });

    expect(
      screen.getByRole("heading", { level: 3, name: EXPECTED.parentAndChild }),
    ).toBeInTheDocument();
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

  it("keeps participant names, roles and user labels out of the card", () => {
    renderSummary({
      participants: {
        first: { gender: "male", id: geralt.id },
        second: { gender: "female", id: ciri.id },
      },
      relationship: makeRelationshipEdge({
        sourceLabel: USER_LABEL.source,
        targetLabel: USER_LABEL.target,
      }),
    });

    expect(
      screen.getByRole("heading", { level: 3, name: EXPECTED.guardianAndWard }),
    ).toBeInTheDocument();
    expect(screen.queryByText(geralt.name)).not.toBeInTheDocument();
    expect(screen.queryByText(ciri.name)).not.toBeInTheDocument();
    expect(screen.queryByText(EXPECTED.guardian)).not.toBeInTheDocument();
    expect(screen.queryByText(USER_LABEL.source)).not.toBeInTheDocument();
    expect(screen.queryByText(USER_LABEL.target)).not.toBeInTheDocument();
  });
});

describe("RelationshipPanelSummary current state", () => {
  it("closes the card with the state under the label it is given", () => {
    renderSummary({
      currentState: ENDED,
      relationship: PARENT_EDGE,
      stateLabel: copy.details.stateInBook,
    });

    const card = within(screen.getByText(isSummaryCard));
    const footer = within(card.getByText(isStatePlacedAt("cardFooter")));
    expect(
      footer.getByRole("heading", { level: 4, name: copy.details.stateInBook }),
    ).toBeInTheDocument();
    expect(footer.getByText(copy.statuses.ended)).toBeInTheDocument();
  });

  it("leaves the state out of the card when there is none", () => {
    renderSummary({ relationship: PARENT_EDGE });

    expect(
      screen.getByRole("heading", { level: 3, name: EXPECTED.parentAndChild }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: copy.details.state })).not.toBeInTheDocument();
    expect(screen.queryByText(isStatePlacedAt("cardFooter"))).not.toBeInTheDocument();
  });

  it("shows the state on its own right after the spoiler gate of a hidden type", () => {
    renderSummary({ currentState: ENDED, relationship: makeMaskedRelationshipEdge() });

    const gateTitle = screen.getByText(copy.details.type.hiddenTitle);
    const standalone = screen.getByText(isStatePlacedAt("standalone"));
    expect(gateTitle.compareDocumentPosition(standalone)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      within(standalone).getByRole("heading", { level: 3, name: copy.details.state }),
    ).toBeInTheDocument();
    expect(within(standalone).getByText(copy.statuses.ended)).toBeInTheDocument();
    expect(screen.queryByText(isSummaryCard)).not.toBeInTheDocument();
  });

  it("shows no state beside the spoiler gate when there is none", () => {
    renderSummary({ relationship: makeMaskedRelationshipEdge() });

    expect(screen.getByText(copy.details.type.hiddenTitle)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: copy.details.state })).not.toBeInTheDocument();
    expect(screen.queryByText(isStatePlacedAt("standalone"))).not.toBeInTheDocument();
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

describe("RelationshipPanelSummary revealed type", () => {
  it("offers Hide relationship type beside the title when a hide callback is given", async () => {
    const onHide = vi.fn();
    renderSummary({ onHide, relationship: makeRelationshipEdge() });

    await userEvent.click(screen.getByRole("button", { name: copy.details.type.hide }));

    expect(onHide).toHaveBeenCalledOnce();
  });

  it("offers no Hide button on a type that was never hidden", () => {
    renderSummary({ relationship: makeRelationshipEdge() });

    expect(screen.queryByRole("button", { name: copy.details.type.hide })).not.toBeInTheDocument();
  });
});
