import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphTreeStats as RowStats } from "../../model/workspace/graph-tree-stats";

import { GraphTreeStatsRow } from "./graph-tree-stats-row";

const stats = messages.relationships.workspace.tree.stats;

const networkStats = messages.relationships.workspace.network.stats;

const TOTALS = { characters: 176, pairs: 290, relationships: 335 } as const;

const READY: RowStats = { kind: "ready", totals: TOTALS };

function renderRow(rowStats: RowStats) {
  renderWithProviders(<GraphTreeStatsRow stats={rowStats} />);
}

function statItemTexts(list: HTMLElement): (null | string)[] {
  return within(list)
    .getAllByRole("listitem", { hidden: true })
    .map((item) => item.textContent);
}

describe("GraphTreeStatsRow counters", () => {
  it("lists characters, linked pairs and relationships in order, each label before its count", () => {
    renderRow(READY);

    expect(statItemTexts(screen.getByRole("list", { name: stats.label }))).toEqual([
      `${stats.characters}176`,
      `${stats.pairs}290`,
      `${stats.relationships}335`,
    ]);
  });

  it("groups the digits of a large count the Ukrainian way", () => {
    renderRow({ kind: "ready", totals: { ...TOTALS, relationships: 1234 } });

    expect(statItemTexts(screen.getByRole("list", { name: stats.label }))[2]).toBe(
      `${stats.relationships}1\u00A0234`,
    );
  });

  it("explains from its info button that a pair counts once whatever its links", async () => {
    renderRow(READY);

    await userEvent.click(screen.getByRole("button", { name: networkStats.pairsHintLabel }));

    expect(
      await screen.findByRole("dialog", { name: networkStats.pairsHintLabel }),
    ).toHaveTextContent(networkStats.pairsHint);
  });

  it("adds no scope caption under the counters", () => {
    renderRow(READY);

    for (const caption of Object.values(networkStats.scope)) {
      expect(screen.queryByText(caption)).not.toBeInTheDocument();
    }
    expect(screen.getByRole("list", { name: stats.label })).not.toHaveAccessibleDescription();
  });
});

describe("GraphTreeStatsRow while the family tree loads", () => {
  it("announces no counters list", () => {
    renderRow({ kind: "loading" });

    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("lays the labels out hidden from assistive technology with no count yet", () => {
    renderRow({ kind: "loading" });

    expect(statItemTexts(screen.getByRole("list", { hidden: true }))).toEqual([
      stats.characters,
      stats.pairs,
      stats.relationships,
    ]);
  });

  it("offers no pairs hint button", () => {
    renderRow({ kind: "loading" });

    expect(
      screen.queryByRole("button", { name: networkStats.pairsHintLabel }),
    ).not.toBeInTheDocument();
  });
});
