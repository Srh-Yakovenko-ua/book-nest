import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type {
  GraphNetworkStatsScope as RowScope,
  GraphNetworkStats as RowStats,
} from "../../model/workspace/graph-network-stats";

import { GraphNetworkStatsRow } from "./graph-network-stats-row";

const stats = messages.relationships.workspace.network.stats;

const TOTALS = { characters: 176, groups: 22, pairs: 325 } as const;

function readyStats(scope: RowScope = "all"): RowStats {
  return { kind: "ready", scope, totals: TOTALS };
}

function renderRow(rowStats: RowStats) {
  renderWithProviders(<GraphNetworkStatsRow stats={rowStats} />);
}

function statItemTexts(list: HTMLElement): (null | string)[] {
  return within(list)
    .getAllByRole("listitem", { hidden: true })
    .map((item) => item.textContent);
}

describe("GraphNetworkStatsRow counters", () => {
  it("lists characters, groups and linked pairs in order, each label before its count", () => {
    renderRow(readyStats());

    expect(statItemTexts(screen.getByRole("list", { name: stats.label }))).toEqual([
      `${stats.characters}176`,
      `${stats.groups}22`,
      `${stats.pairs}325`,
    ]);
  });

  it("groups the digits of a large count the Ukrainian way", () => {
    renderRow({ kind: "ready", scope: "all", totals: { ...TOTALS, characters: 1234 } });

    expect(statItemTexts(screen.getByRole("list", { name: stats.label }))[0]).toBe(
      `${stats.characters}1\u00a0234`,
    );
  });

  it("explains from its info button that a pair counts once whatever its links", async () => {
    renderRow(readyStats());

    await userEvent.click(screen.getByRole("button", { name: stats.pairsHintLabel }));

    expect(await screen.findByRole("dialog", { name: stats.pairsHintLabel })).toHaveTextContent(
      stats.pairsHint,
    );
  });
});

describe("GraphNetworkStatsRow while the network loads", () => {
  it("announces no counters list", () => {
    renderRow({ kind: "loading" });

    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("lays the labels out hidden from assistive technology with no count yet", () => {
    renderRow({ kind: "loading" });

    expect(statItemTexts(screen.getByRole("list", { hidden: true }))).toEqual([
      stats.characters,
      stats.groups,
      stats.pairs,
    ]);
  });

  it("offers no pairs hint button", () => {
    renderRow({ kind: "loading" });

    expect(screen.queryByRole("button", { name: stats.pairsHintLabel })).not.toBeInTheDocument();
  });
});

describe("GraphNetworkStatsRow scope caption", () => {
  it.each<{ caption: string; scope: RowScope }>([
    { caption: stats.scope.filtered, scope: "filtered" },
    { caption: stats.scope.partial, scope: "partial" },
  ])("describes the counters as covering the $scope network", ({ caption, scope }) => {
    renderRow(readyStats(scope));

    expect(screen.getByText(caption)).toBeInTheDocument();
    expect(screen.getByRole("list", { name: stats.label })).toHaveAccessibleDescription(caption);
  });

  it("shows both the filtered and the partial captions for a partial filtered network", () => {
    renderRow(readyStats("partialFiltered"));

    const list = screen.getByRole("list", { name: stats.label });
    for (const caption of [stats.scope.filtered, stats.scope.partial]) {
      expect(screen.getByText(caption)).toBeInTheDocument();
      expect(list).toHaveAccessibleDescription(expect.stringContaining(caption));
    }
  });

  it("adds no caption while the counters cover the whole network", () => {
    renderRow(readyStats("all"));

    for (const caption of Object.values(stats.scope)) {
      expect(screen.queryByText(caption)).not.toBeInTheDocument();
    }
    expect(screen.getByRole("list", { name: stats.label })).not.toHaveAccessibleDescription();
  });
});
