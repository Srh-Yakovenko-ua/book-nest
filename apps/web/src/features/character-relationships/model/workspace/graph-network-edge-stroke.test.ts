import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type {
  NetworkEdgeKind,
  NetworkEdgeState,
  NetworkEdgeStroke,
} from "./graph-network-edge-stroke";

import { toNetworkAggregateKind, toNetworkEdgeStroke } from "./graph-network-edge-stroke";

const KINDS: readonly NetworkEdgeKind[] = ["groupLink", "memberLink", "pair"];

const STATES: readonly NetworkEdgeState[] = ["idle", "emphasized", "selected", "dimmed"];

describe("toNetworkEdgeStroke", () => {
  it.each<{ dash: Nullable<string>; kind: NetworkEdgeKind; label: string }>([
    { dash: null, kind: "groupLink", label: "keeps a group link solid" },
    { dash: "6 6", kind: "memberLink", label: "keeps a member link dashed" },
    { dash: null, kind: "pair", label: "keeps a pair line solid" },
  ])("$label in every state", ({ dash, kind }) => {
    const dashes = STATES.map((state) => toNetworkEdgeStroke({ kind, pairCount: 3, state }).dash);

    expect(dashes).toEqual([dash, dash, dash, dash]);
  });

  it.each<{
    counts: Record<NetworkEdgeState, NetworkEdgeStroke["count"]>;
    kind: NetworkEdgeKind;
    label: string;
  }>([
    {
      counts: { dimmed: "always", emphasized: "pinned", idle: "always", selected: "pinned" },
      kind: "groupLink",
      label: "shows the count on a group link in every state and pins it while highlighted",
    },
    {
      counts: { dimmed: "hidden", emphasized: "pinned", idle: "details", selected: "pinned" },
      kind: "memberLink",
      label: "pins a highlighted member link count and shows an idle one at details zoom",
    },
    {
      counts: { dimmed: "hidden", emphasized: "hidden", idle: "hidden", selected: "hidden" },
      kind: "pair",
      label: "never shows a count on a pair line",
    },
  ])("$label", ({ counts, kind }) => {
    const shown = Object.fromEntries(
      STATES.map((state): [NetworkEdgeState, NetworkEdgeStroke["count"]] => [
        state,
        toNetworkEdgeStroke({ kind, pairCount: 3, state }).count,
      ]),
    );

    expect(shown).toEqual(counts);
  });

  it("thickens a group link as its pair count grows", () => {
    const widthOf = (pairCount: number) =>
      toNetworkEdgeStroke({ kind: "groupLink", pairCount, state: "idle" }).width;

    expect({
      fromFewToMany: widthOf(28) > widthOf(4),
      fromOneToFew: widthOf(4) > widthOf(1),
    }).toEqual({ fromFewToMany: true, fromOneToFew: true });
  });

  it("caps an idle group link at 5 px however many pairs it carries", () => {
    const widths = [28, 1000].map(
      (pairCount) => toNetworkEdgeStroke({ kind: "groupLink", pairCount, state: "idle" }).width,
    );

    expect(Math.max(...widths)).toBeLessThanOrEqual(5);
  });

  it("draws a member link 1.5 px wide whatever its pair count", () => {
    const widths = [1, 4, 28].map(
      (pairCount) => toNetworkEdgeStroke({ kind: "memberLink", pairCount, state: "idle" }).width,
    );

    expect(widths).toEqual([1.5, 1.5, 1.5]);
  });

  it.each<{ state: NetworkEdgeState; tone: NetworkEdgeStroke["tone"] }>([
    { state: "idle", tone: "neutral" },
    { state: "emphasized", tone: "accent" },
    { state: "selected", tone: "accent" },
    { state: "dimmed", tone: "muted" },
  ])("gives every kind of line the $tone tone when $state", ({ state, tone }) => {
    const tones = KINDS.map((kind) => toNetworkEdgeStroke({ kind, pairCount: 3, state }).tone);

    expect(tones).toEqual([tone, tone, tone]);
  });

  it("dims every kind of line to 0.7 opacity and 1.25 px whatever its pair count", () => {
    const dimmed = KINDS.map((kind) => {
      const { opacity, width } = toNetworkEdgeStroke({ kind, pairCount: 28, state: "dimmed" });
      return { kind, opacity, width };
    });

    expect(dimmed).toEqual([
      { kind: "groupLink", opacity: 0.7, width: 1.25 },
      { kind: "memberLink", opacity: 0.7, width: 1.25 },
      { kind: "pair", opacity: 0.7, width: 1.25 },
    ]);
  });

  it.each(KINDS)("widens a %s from idle to emphasized to selected", (kind) => {
    const widthWhen = (state: NetworkEdgeState) =>
      toNetworkEdgeStroke({ kind, pairCount: 4, state }).width;

    expect({
      emphasizedOverIdle: widthWhen("emphasized") > widthWhen("idle"),
      selectedOverEmphasized: widthWhen("selected") > widthWhen("emphasized"),
    }).toEqual({ emphasizedOverIdle: true, selectedOverEmphasized: true });
  });

  it.each<{ kind: Exclude<NetworkEdgeKind, "groupLink">; widths: number[] }>([
    { kind: "memberLink", widths: [1.5, 2.25, 3] },
    { kind: "pair", widths: [1.75, 2.5, 3.25] },
  ])("widens a $kind by 0.75 px when emphasized and 1.5 px when selected", ({ kind, widths }) => {
    const states: NetworkEdgeState[] = ["idle", "emphasized", "selected"];
    const shown = states.map((state) => toNetworkEdgeStroke({ kind, pairCount: 4, state }).width);

    expect(shown).toEqual(widths);
  });
});

describe("toNetworkAggregateKind", () => {
  it.each<{ kind: NetworkEdgeKind; label: string; sourceId: string; targetId: string }>([
    {
      kind: "groupLink",
      label: "two groups",
      sourceId: "cluster:group:north",
      targetId: "cluster:group:south",
    },
    {
      kind: "memberLink",
      label: "a character and a group",
      sourceId: "character-01",
      targetId: "cluster:group:south",
    },
    {
      kind: "memberLink",
      label: "a group and a character",
      sourceId: "cluster:group:north",
      targetId: "character-01",
    },
  ])("treats a link between $label as a $kind", ({ kind, sourceId, targetId }) => {
    expect(toNetworkAggregateKind({ sourceId, targetId })).toBe(kind);
  });
});
