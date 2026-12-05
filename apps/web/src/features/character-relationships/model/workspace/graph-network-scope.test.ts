import type { CharacterGraphView } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type {
  NetworkFocusState,
  NetworkGroupsAvailability,
  NetworkUnfilteredScope,
} from "./graph-network-scope";

import { makeRelationshipGraph, makeRelationshipGraphNode } from "../relationships.fixtures";
import { buildNetworkIndex } from "./graph-network-index";
import {
  toNetworkFocusState,
  toNetworkGroupsAvailability,
  toNetworkUnfilteredScope,
} from "./graph-network-scope";

const BUCKET = {
  north: "cluster:group:north",
  south: "cluster:group:south",
  west: "cluster:group:west",
} as const;

const GROUPED = makeRelationshipGraph({
  clusters: [
    { groupType: "family", id: "north", kind: "group", name: "Kaer Morhen", size: 1 },
    { groupType: "family", id: "south", kind: "group", name: "Vengerberg", size: 1 },
  ],
  edges: [],
  nodes: [
    makeRelationshipGraphNode({ clusterId: "north", id: "north-01" }),
    makeRelationshipGraphNode({ clusterId: "south", id: "south-01" }),
  ],
});

const NORTH_ONLY = makeRelationshipGraph({
  clusters: [{ groupType: "family", id: "north", kind: "group", name: "Kaer Morhen", size: 1 }],
  edges: [],
  nodes: [makeRelationshipGraphNode({ clusterId: "north", id: "north-01" })],
});

const NORTH_INDEX = buildNetworkIndex({ graph: NORTH_ONLY });

const UNGROUPED = makeRelationshipGraph({
  clusters: [],
  edges: [],
  nodes: [makeRelationshipGraphNode({ clusterId: null, id: "stray-01" })],
});

const EMPTY = makeRelationshipGraph({ clusters: [], edges: [], nodes: [] });

const FAILED = { kind: "failed", retry: vi.fn() } satisfies NetworkUnfilteredScope;

describe("toNetworkUnfilteredScope", () => {
  it.each([true, false])("waits while no unfiltered map has arrived, settled %s", (isSettled) => {
    const scope = toNetworkUnfilteredScope({
      data: undefined,
      isError: false,
      isRefreshing: false,
      isSettled,
      retry: vi.fn(),
    });

    expect(scope).toEqual({ kind: "pending" });
  });

  it("fails with its retry when the request errored before any map arrived", () => {
    const retry = vi.fn();

    const scope = toNetworkUnfilteredScope({
      data: undefined,
      isError: true,
      isRefreshing: false,
      isSettled: true,
      retry,
    });

    expect(scope).toEqual({ kind: "failed", retry });
  });

  it.each([true, false])("flags a settled whole response refetching %s", (isRefreshing) => {
    const scope = scopeOf({ graph: GROUPED, isRefreshing, isSettled: true });

    expect(scope).toMatchObject({ isRefreshing, kind: "complete" });
  });

  it("treats a settled whole response as complete", () => {
    expect(bucketIdsOf(scopeOf({ graph: GROUPED, isSettled: true }))).toEqual({
      bucketIds: [BUCKET.north, BUCKET.south],
      kind: "complete",
    });
  });

  it.each<{ graph: CharacterGraphView; isSettled: boolean; label: string }>([
    { graph: truncated(GROUPED), isSettled: true, label: "a truncated response" },
    { graph: GROUPED, isSettled: false, label: "placeholder, stale or failed data" },
  ])("treats $label as provisional", ({ graph, isSettled }) => {
    expect(bucketIdsOf(scopeOf({ graph, isSettled }))).toEqual({
      bucketIds: [BUCKET.north, BUCKET.south],
      kind: "provisional",
    });
  });
});

describe("toNetworkFocusState", () => {
  it("reads no focus while no group is focused", () => {
    const state = toNetworkFocusState({
      bucketId: null,
      filtered: NORTH_INDEX,
      unfiltered: scopeOf({ graph: GROUPED, isSettled: true }),
    });

    expect(state).toEqual({ kind: "none" });
  });

  it("finds the focused group on the filtered map while the unfiltered map is pending", () => {
    const state = toNetworkFocusState({
      bucketId: BUCKET.north,
      filtered: NORTH_INDEX,
      unfiltered: { kind: "pending" },
    });

    expect(state).toMatchObject({
      bucket: { id: BUCKET.north, memberIds: ["north-01"] },
      kind: "present",
    });
  });

  it.each<{ label: string; unfiltered: NetworkUnfilteredScope }>([
    { label: "failed", unfiltered: FAILED },
    {
      label: "refreshing",
      unfiltered: scopeOf({ graph: GROUPED, isRefreshing: true, isSettled: true }),
    },
  ])("finds a filtered focused group while the unfiltered map is $label", ({ unfiltered }) => {
    const state = toNetworkFocusState({
      bucketId: BUCKET.north,
      filtered: NORTH_INDEX,
      unfiltered,
    });

    expect(state).toMatchObject({
      bucket: { id: BUCKET.north, memberIds: ["north-01"] },
      kind: "present",
    });
  });

  it.each<{ label: string; unfiltered: NetworkUnfilteredScope }>([
    { label: "a complete", unfiltered: scopeOf({ graph: GROUPED, isSettled: true }) },
    { label: "a truncated", unfiltered: scopeOf({ graph: truncated(GROUPED), isSettled: true }) },
    { label: "a placeholder", unfiltered: scopeOf({ graph: GROUPED, isSettled: false }) },
    {
      label: "a refreshing complete",
      unfiltered: scopeOf({ graph: GROUPED, isRefreshing: true, isSettled: true }),
    },
  ])("keeps a group the filters emptied, found in $label unfiltered map", ({ unfiltered }) => {
    const state = toNetworkFocusState({
      bucketId: BUCKET.south,
      filtered: NORTH_INDEX,
      unfiltered,
    });

    expect(state).toMatchObject({
      bucket: { id: BUCKET.south, label: { kind: "group", name: "Vengerberg" } },
      kind: "filteredEmpty",
    });
  });

  it("confirms a group missing from a complete unfiltered map", () => {
    const state = toNetworkFocusState({
      bucketId: BUCKET.west,
      filtered: NORTH_INDEX,
      unfiltered: scopeOf({ graph: GROUPED, isSettled: true }),
    });

    expect(state).toEqual({ kind: "confirmedMissing" });
  });

  it.each<{ label: string; state: NetworkFocusState; unfiltered: NetworkUnfilteredScope }>([
    {
      label: "a truncated",
      state: { kind: "unconfirmed", reason: { kind: "partial" } },
      unfiltered: scopeOf({ graph: truncated(GROUPED), isSettled: true }),
    },
    {
      label: "a placeholder, stale or failed",
      state: { kind: "unconfirmed", reason: { kind: "partial" } },
      unfiltered: scopeOf({ graph: GROUPED, isSettled: false }),
    },
    {
      label: "a pending",
      state: { kind: "unconfirmed", reason: { kind: "loading" } },
      unfiltered: { kind: "pending" },
    },
    {
      label: "a failed",
      state: { kind: "unconfirmed", reason: { kind: "error", retry: FAILED.retry } },
      unfiltered: FAILED,
    },
    {
      label: "a refreshing complete",
      state: { kind: "unconfirmed", reason: { kind: "loading" } },
      unfiltered: scopeOf({ graph: GROUPED, isRefreshing: true, isSettled: true }),
    },
  ])("leaves a group missing from $label unfiltered map unconfirmed", ({ state, unfiltered }) => {
    const focus = toNetworkFocusState({ bucketId: BUCKET.west, filtered: NORTH_INDEX, unfiltered });

    expect(focus).toEqual(state);
  });
});

describe("toNetworkGroupsAvailability", () => {
  it.each<{ expected: NetworkGroupsAvailability; label: string; scope: NetworkUnfilteredScope }>([
    {
      expected: "some",
      label: "a complete map with groups",
      scope: scopeOf({ graph: GROUPED, isSettled: true }),
    },
    {
      expected: "some",
      label: "a truncated map with groups",
      scope: scopeOf({ graph: truncated(GROUPED), isSettled: true }),
    },
    {
      expected: "none",
      label: "a complete map of characters without a group",
      scope: scopeOf({ graph: UNGROUPED, isSettled: true }),
    },
    {
      expected: "unknown",
      label: "a truncated map of characters without a group",
      scope: scopeOf({ graph: truncated(UNGROUPED), isSettled: true }),
    },
    {
      expected: "unknown",
      label: "a placeholder map of characters without a group",
      scope: scopeOf({ graph: UNGROUPED, isSettled: false }),
    },
    {
      expected: "unknown",
      label: "a complete map without characters",
      scope: scopeOf({ graph: EMPTY, isSettled: true }),
    },
    { expected: "unknown", label: "a pending map", scope: { kind: "pending" } },
    { expected: "unknown", label: "a failed map", scope: FAILED },
  ])("reads the groups of $label as $expected", ({ expected, scope }) => {
    expect(toNetworkGroupsAvailability(scope)).toBe(expected);
  });
});

function bucketIdsOf(scope: NetworkUnfilteredScope) {
  return scope.kind === "pending" || scope.kind === "failed"
    ? { kind: scope.kind }
    : { bucketIds: scope.index.buckets.map((bucket) => bucket.id).sort(), kind: scope.kind };
}

function scopeOf({
  graph,
  isRefreshing = false,
  isSettled,
}: {
  graph: CharacterGraphView;
  isRefreshing?: boolean;
  isSettled: boolean;
}): NetworkUnfilteredScope {
  return toNetworkUnfilteredScope({
    data: { graph, kind: "graph" },
    isError: false,
    isRefreshing,
    isSettled,
    retry: vi.fn(),
  });
}

function truncated(graph: CharacterGraphView): CharacterGraphView {
  return { ...graph, hiddenContent: { ...graph.hiddenContent, truncated: true } };
}
