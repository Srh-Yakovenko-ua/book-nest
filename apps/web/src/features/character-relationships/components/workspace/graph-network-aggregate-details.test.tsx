import type { CharacterGraphEdgeView } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphNetworkAggregatePair } from "./graph-network-aggregate-details";
import type {
  GraphNetworkAggregateEnds,
  GraphNetworkAggregateGroupEnd,
} from "./graph-network-panel-target";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { GraphNetworkAggregateDetails } from "./graph-network-aggregate-details";

const copy = {
  aggregate: messages.relationships.workspace.networkPanel.aggregate,
  hiddenType: messages.relationships.workspace.connection.hidden,
  pairTitles: messages.relationships.pairTitles,
  scope: messages.relationships.workspace.network.stats.scope,
  ungrouped: messages.relationships.workspace.cluster.ungrouped,
};

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace",
});

const SIDES = { source: "House Stark", target: "House Lannister" } as const;

const PAIR_COUNT = 7;

const ARYA = makeRelationshipGraphNode({ id: "arya", name: "Arya Stark" });

const TYPES = {
  enemy: { category: "conflict", directionality: "symmetric", type: "enemy_of" },
  hidden: { category: null, directionality: null, type: null, typeHidden: true },
  spouse: { category: "family", directionality: "symmetric", type: "spouse_of" },
} as const satisfies Record<string, Partial<CharacterGraphEdgeView>>;

const ENDS = {
  characterGroup: {
    first: { kind: "character", label: ARYA.displayName, node: ARYA },
    kind: "characterGroup",
    second: groupEnd(SIDES.target),
  },
  groups: { first: groupEnd(SIDES.source), kind: "groups", second: groupEnd(SIDES.target) },
} satisfies Record<string, GraphNetworkAggregateEnds>;

const EXPLORE = {
  groupPrefix: exploreName(""),
  ungrouped: exploreName(copy.ungrouped, "ungrouped"),
};

function exploreActions(): HTMLElement[] {
  return screen.getAllByRole("button", {
    name: (name) => name.startsWith(EXPLORE.groupPrefix) || name === EXPLORE.ungrouped,
  });
}

function exploreName(group: string, kind: "group" | "ungrouped" = "group"): string {
  return translate("networkPanel.aggregate.goToGroup", { group, kind });
}

function groupEnd(name: string): GraphNetworkAggregateGroupEnd {
  return {
    bucket: { id: `group-${name}`, key: name, label: { kind: "group", name }, memberIds: [] },
    kind: "group",
    label: name,
  };
}

function linkHeading({ source, target }: { source: string; target: string }): HTMLElement {
  return screen.getByRole("heading", {
    name: translate("networkPanel.aggregate.title", { source, target }),
  });
}

function pairCountSummary(count: number): HTMLElement {
  const expected = translate.markup("networkPanel.aggregate.pairCount", {
    accent: (chunks: string) => chunks,
    count,
    formatted: String(count),
  });
  return screen.getByText((_, element) => element?.textContent === expected);
}

function pairList(): HTMLElement {
  return screen.getByRole("region", { name: copy.aggregate.pairs.title });
}

function pairOf(
  number: number,
  types: readonly Partial<CharacterGraphEdgeView>[] = [TYPES.enemy],
): GraphNetworkAggregatePair {
  const first = makeRelationshipGraphNode({ id: `stark-${number}`, name: `Stark ${number}` });
  const second = makeRelationshipGraphNode({
    id: `lannister-${number}`,
    name: `Lannister ${number}`,
  });
  return {
    connectionId: `connection-${number}`,
    edges: types.map((type, index) =>
      makeRelationshipGraphEdge({
        id: `edge-${number}-${index}`,
        source: first.id,
        target: second.id,
        ...type,
      }),
    ),
    first,
    second,
  };
}

function pairRow(number: number): HTMLElement {
  const names = translate("networkPanel.aggregate.pairs.names", {
    first: `Stark ${number}`,
    second: `Lannister ${number}`,
  });
  return within(pairList()).getByRole("button", { name: (name) => name.includes(`${names}:`) });
}

function pairRows(): HTMLElement[] {
  return within(pairList()).getAllByRole("listitem");
}

function pairsOf(count: number): GraphNetworkAggregatePair[] {
  return Array.from({ length: count }, (_, index) => pairOf(index + 1));
}

function renderDetails(
  overrides: Partial<ComponentProps<typeof GraphNetworkAggregateDetails>> = {},
) {
  renderWithProviders(
    <GraphNetworkAggregateDetails
      ends={ENDS.groups}
      explore={[
        { kind: "group", label: SIDES.source, onExplore: vi.fn() },
        { kind: "group", label: SIDES.target, onExplore: vi.fn() },
      ]}
      hasMaskedDetails
      initial={null}
      isPartial={false}
      onOpenConnection={vi.fn()}
      pairCount={PAIR_COUNT}
      pairs={pairsOf(PAIR_COUNT)}
      {...overrides}
    />,
  );
}

function searchBox(): HTMLElement {
  return within(pairList()).getByRole("searchbox", { name: copy.aggregate.pairs.search });
}

describe("GraphNetworkAggregateDetails", () => {
  it("names both groups of the link in its heading", () => {
    renderDetails();

    expect(linkHeading(SIDES)).toBeInTheDocument();
  });

  it("shows the character end with its initial and the group end without one", () => {
    renderDetails({ ends: ENDS.characterGroup });

    const heading = linkHeading({ source: ARYA.displayName, target: SIDES.target });
    expect(within(heading).getByText("A")).toBeInTheDocument();
    expect(within(heading).queryByText("H")).not.toBeInTheDocument();
  });

  it("counts the 7 pairs of characters as a single figure", () => {
    renderDetails();

    expect(within(pairCountSummary(7)).getByText("7")).toBeInTheDocument();
  });

  it("shows no record statistics or category breakdown beside the pair list", () => {
    renderDetails();

    expect(screen.getAllByRole("region")).toEqual([pairList()]);
  });

  it("lists all 7 pairs at once without a preview", () => {
    renderDetails();

    expect(pairRows()).toHaveLength(7);
  });

  it("shows the first 40 of 45 pairs and says how many are shown", () => {
    renderDetails({ pairCount: 45, pairs: pairsOf(45) });

    expect(pairRows()).toHaveLength(40);
    expect(
      within(pairList()).getByText(
        translate("networkPanel.list.shown.pairs", { shown: 40, total: 45 }),
      ),
    ).not.toHaveClass("sr-only");
  });

  it("keeps the total of 7 pairs for screen readers only while every pair is listed", () => {
    renderDetails();

    const status = within(pairList()).getByRole("status");
    expect(status).toHaveTextContent(translate("networkPanel.list.total.pairs", { total: 7 }));
    expect(status).toHaveClass("sr-only");
  });

  it("shows the pair total of a partial network as covering only the received part", () => {
    renderDetails({ isPartial: true });

    const status = within(pairList()).getByRole("status");
    expect(status).toHaveTextContent(
      translate("networkPanel.list.partial", {
        status: translate("networkPanel.list.total.pairs", { total: 7 }),
      }),
    );
    expect(status).not.toHaveClass("sr-only");
  });

  it("says there are no pairs to show when the link has none", () => {
    renderDetails({ pairCount: 0, pairs: [] });

    expect(within(pairList()).getByText(copy.aggregate.pairs.empty)).toBeInTheDocument();
  });

  it("filters the pairs by a typed name while the pair count stays 7", async () => {
    renderDetails();

    await userEvent.type(searchBox(), "Lannister 3");

    expect(pairRows()).toHaveLength(1);
    expect(pairRow(3)).toBeInTheDocument();
    expect(pairCountSummary(7)).toBeInTheDocument();
  });

  it("says how many of the 7 pairs match the typed name", async () => {
    renderDetails();

    await userEvent.type(searchBox(), "Lannister 3");

    expect(
      within(pairList()).getByText(
        translate("networkPanel.list.found.pairs", { matches: 1, total: 7 }),
      ),
    ).not.toHaveClass("sr-only");
  });

  it("tells the shown pairs, the matches and all pairs apart when the matches fill more than a page", async () => {
    const spouses = Array.from({ length: 5 }, (_, index) => pairOf(46 + index, [TYPES.spouse]));
    renderDetails({ pairCount: 50, pairs: [...pairsOf(45), ...spouses] });

    await userEvent.type(searchBox(), copy.pairTitles.enemy_of);

    expect(pairRows()).toHaveLength(40);
    expect(
      within(pairList()).getByText(
        translate("networkPanel.list.foundShown.pairs", { matches: 45, shown: 40, total: 50 }),
      ),
    ).toBeInTheDocument();
  });

  it("lists all 7 pairs again once the typed name is cleared", async () => {
    renderDetails();

    await userEvent.type(searchBox(), "Lannister 3");
    await userEvent.clear(searchBox());

    expect(pairRows()).toHaveLength(7);
    expect(
      within(pairList()).queryByText(
        translate("networkPanel.list.found.pairs", { matches: 1, total: 7 }),
      ),
    ).not.toBeInTheDocument();
  });

  it("restores the search query the list was left with", () => {
    renderDetails({
      initial: {
        expanded: true,
        limit: 40,
        query: "Stark 3",
        rowKey: "connection-3",
        scrollTop: 0,
      },
    });

    expect(searchBox()).toHaveValue("Stark 3");
    expect(pairRows()).toHaveLength(1);
  });

  it("shows each relationship type of a pair as its own chip", () => {
    renderDetails({ pairCount: 1, pairs: [pairOf(1, [TYPES.enemy, TYPES.spouse])] });

    const row = pairRow(1);
    expect(within(row).getByText(copy.pairTitles.enemy_of)).toBeInTheDocument();
    expect(within(row).getByText(copy.pairTitles.spouse_of)).toBeInTheDocument();
  });

  it("shows a hidden relationship type as a hidden chip", () => {
    renderDetails({ pairCount: 1, pairs: [pairOf(1, [TYPES.hidden, TYPES.enemy])] });

    expect(within(pairRow(1)).getByText(copy.hiddenType)).toBeInTheDocument();
  });

  it("notes a partial network that the pairs cover only the received part", () => {
    renderDetails({ isPartial: true });

    expect(screen.getByText(copy.scope.partial)).toBeInTheDocument();
  });

  it("leaves the partial network note out when the whole network was received", () => {
    renderDetails();

    expect(screen.queryByText(copy.scope.partial)).not.toBeInTheDocument();
  });

  it("notes that some details are hidden when some records are masked", () => {
    renderDetails();

    expect(screen.getByText(copy.aggregate.masked)).toBeInTheDocument();
  });

  it("leaves the hidden details note out when no record is masked", () => {
    renderDetails({ hasMaskedDetails: false });

    expect(screen.queryByText(copy.aggregate.masked)).not.toBeInTheDocument();
  });

  it("opens the clicked pair by its connection id and remembers its row", async () => {
    const onOpenConnection = vi.fn();
    renderDetails({ onOpenConnection });

    await userEvent.click(pairRow(3));

    expect(onOpenConnection).toHaveBeenCalledExactlyOnceWith({
      connectionId: "connection-3",
      list: expect.objectContaining({ rowKey: "connection-3" }),
    });
  });

  it("remembers the search query with the pair opened from a filtered list", async () => {
    const onOpenConnection = vi.fn();
    renderDetails({ onOpenConnection });

    await userEvent.type(searchBox(), "Lannister 3");
    await userEvent.click(pairRow(3));

    expect(onOpenConnection).toHaveBeenCalledExactlyOnceWith({
      connectionId: "connection-3",
      list: expect.objectContaining({ query: "Lannister 3", rowKey: "connection-3" }),
    });
  });

  it("offers one explore action per group of a link between two groups", () => {
    renderDetails();

    expect(exploreActions()).toEqual([
      screen.getByRole("button", { name: exploreName(SIDES.source) }),
      screen.getByRole("button", { name: exploreName(SIDES.target) }),
    ]);
  });

  it("offers a single explore action for a link between a character and a group", () => {
    renderDetails({ explore: [{ kind: "group", label: SIDES.target, onExplore: vi.fn() }] });

    expect(exploreActions()).toEqual([
      screen.getByRole("button", { name: exploreName(SIDES.target) }),
    ]);
  });

  it("names the explore action of the ungrouped side without a group name", () => {
    renderDetails({
      explore: [
        { kind: "group", label: SIDES.source, onExplore: vi.fn() },
        { kind: "ungrouped", label: copy.ungrouped, onExplore: vi.fn() },
      ],
    });

    expect(exploreActions()).toEqual([
      screen.getByRole("button", { name: exploreName(SIDES.source) }),
      screen.getByRole("button", { name: EXPLORE.ungrouped }),
    ]);
  });

  it("explores only the chosen group and nothing before the choice", async () => {
    const exploreSource = vi.fn();
    const exploreTarget = vi.fn();
    renderDetails({
      explore: [
        { kind: "group", label: SIDES.source, onExplore: exploreSource },
        { kind: "group", label: SIDES.target, onExplore: exploreTarget },
      ],
    });

    expect(exploreTarget).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: exploreName(SIDES.target) }));

    expect(exploreTarget).toHaveBeenCalledOnce();
    expect(exploreSource).not.toHaveBeenCalled();
  });
});
