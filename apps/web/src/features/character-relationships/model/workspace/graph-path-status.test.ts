import type { CharacterRelationshipPathView } from "@app/shared";

import { describe, expect, it } from "vitest";

import {
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
  RELATIONSHIP_FIXTURE,
} from "../relationships.fixtures";
import {
  type GraphPathEndpointKey,
  toGraphPathSearchMode,
  toGraphPathStatus,
} from "./graph-path-status";

type StatusInput = Parameters<typeof toGraphPathStatus>[0];

const ENDPOINT_KEYS: readonly GraphPathEndpointKey[] = ["from", "to"];

const PARAMS = {
  both: { from: RELATIONSHIP_FIXTURE.geralt.id, to: RELATIONSHIP_FIXTURE.ciri.id },
  none: { from: null, to: null },
  onlyFrom: { from: RELATIONSHIP_FIXTURE.geralt.id, to: null },
  onlyTo: { from: null, to: RELATIONSHIP_FIXTURE.ciri.id },
  same: { from: RELATIONSHIP_FIXTURE.geralt.id, to: RELATIONSHIP_FIXTURE.geralt.id },
} as const;

const ENDPOINT = {
  idle: { data: undefined, isError: false, isFetching: false },
  loading: { data: undefined, isError: false, isFetching: true },
  unavailable: { data: { kind: "unavailable" }, isError: false, isFetching: false },
  valid: { data: { kind: "valid" }, isError: false, isFetching: false },
} as const;

const HALF_FILLED = [
  { emptyField: "to", filled: "from", params: PARAMS.onlyFrom },
  { emptyField: "from", filled: "to", params: PARAMS.onlyTo },
] as const;

const IDLE_ENDPOINTS = { from: ENDPOINT.idle, to: ENDPOINT.idle } as const;

const VALID_ENDPOINTS = { from: ENDPOINT.valid, to: ENDPOINT.valid } as const;

const FAILED = { data: undefined, isError: true, isFetching: false } as const;

const FAILED_AND_REFETCHING = { data: undefined, isError: true, isFetching: true } as const;

const FOUND_PATH: CharacterRelationshipPathView = {
  edges: [makeRelationshipGraphEdge()],
  found: true,
  fromId: RELATIONSHIP_FIXTURE.geralt.id,
  nodes: [
    makeRelationshipGraphNode(RELATIONSHIP_FIXTURE.geralt),
    makeRelationshipGraphNode(RELATIONSHIP_FIXTURE.ciri),
  ],
  toId: RELATIONSHIP_FIXTURE.ciri.id,
};

function pathQuery(data: CharacterRelationshipPathView | undefined): StatusInput["path"] {
  return { data, isError: false, isFetching: false };
}

function statusInput(overrides: Partial<StatusInput> = {}): StatusInput {
  return {
    endpoints: VALID_ENDPOINTS,
    isSubmitted: true,
    params: PARAMS.both,
    path: pathQuery(FOUND_PATH),
    ...overrides,
  };
}

function withEndpoint(
  key: GraphPathEndpointKey,
  endpoint: StatusInput["endpoints"][GraphPathEndpointKey],
): StatusInput["endpoints"] {
  return { ...VALID_ENDPOINTS, [key]: endpoint };
}

function withoutPath(searchLimited: boolean | undefined): StatusInput["path"] {
  return pathQuery({ ...FOUND_PATH, edges: [], found: false, nodes: [], searchLimited });
}

describe("toGraphPathSearchMode", () => {
  it.each([
    { mode: "manual", view: "network" },
    { mode: "auto", view: "person" },
    { mode: "auto", view: "tree" },
  ] as const)("searches in $mode mode from the $view view", ({ mode, view }) => {
    expect(toGraphPathSearchMode(view)).toBe(mode);
  });
});

describe("toGraphPathStatus", () => {
  describe("choosing the characters", () => {
    it("starts when neither character is chosen", () => {
      expect(
        toGraphPathStatus(
          statusInput({
            endpoints: IDLE_ENDPOINTS,
            params: PARAMS.none,
            path: pathQuery(undefined),
          }),
        ),
      ).toEqual({ kind: "start" });
    });

    it("asks for the second character when only the first is chosen", () => {
      expect(
        toGraphPathStatus(
          statusInput({
            endpoints: withEndpoint("to", ENDPOINT.idle),
            params: PARAMS.onlyFrom,
            path: pathQuery(undefined),
          }),
        ),
      ).toEqual({ emptyField: "to", kind: "partial" });
    });

    it("asks for the first character when only the second is chosen", () => {
      expect(
        toGraphPathStatus(
          statusInput({
            endpoints: withEndpoint("from", ENDPOINT.idle),
            params: PARAMS.onlyTo,
            path: pathQuery(undefined),
          }),
        ),
      ).toEqual({ emptyField: "from", kind: "partial" });
    });

    it("reports the same character chosen twice", () => {
      expect(toGraphPathStatus(statusInput({ params: PARAMS.same }))).toEqual({ kind: "same" });
    });

    it("is ready when both characters are valid and the search was not submitted", () => {
      expect(
        toGraphPathStatus(statusInput({ isSubmitted: false, path: pathQuery(undefined) })),
      ).toEqual({ kind: "ready" });
    });

    it.each(HALF_FILLED)(
      "asks for the $emptyField character while the failed $filled character is being checked again",
      ({ emptyField, filled, params }) => {
        expect(
          toGraphPathStatus(
            statusInput({
              endpoints: { ...IDLE_ENDPOINTS, [filled]: FAILED_AND_REFETCHING },
              params,
              path: pathQuery(undefined),
            }),
          ),
        ).toEqual({ emptyField, kind: "partial" });
      },
    );

    it.each(ENDPOINT_KEYS)(
      "is ready while the failed %s character is being checked again before the search was submitted",
      (key) => {
        expect(
          toGraphPathStatus(
            statusInput({
              endpoints: withEndpoint(key, FAILED_AND_REFETCHING),
              isSubmitted: false,
              path: pathQuery(undefined),
            }),
          ),
        ).toEqual({ kind: "ready" });
      },
    );
  });

  describe("loading", () => {
    it.each(ENDPOINT_KEYS)("loads while the %s character is being checked", (key) => {
      expect(
        toGraphPathStatus(statusInput({ endpoints: withEndpoint(key, ENDPOINT.loading) })),
      ).toEqual({ kind: "loading" });
    });

    it("loads while the path has not arrived", () => {
      expect(
        toGraphPathStatus(
          statusInput({ path: { data: undefined, isError: false, isFetching: true } }),
        ),
      ).toEqual({ kind: "loading" });
    });

    it("loads while a failed path is being fetched again", () => {
      expect(toGraphPathStatus(statusInput({ path: FAILED_AND_REFETCHING }))).toEqual({
        kind: "loading",
      });
    });

    it.each(ENDPOINT_KEYS)("loads while the failed %s character is being checked again", (key) => {
      expect(
        toGraphPathStatus(statusInput({ endpoints: withEndpoint(key, FAILED_AND_REFETCHING) })),
      ).toEqual({ kind: "loading" });
    });
  });

  describe("failing", () => {
    it("reports an error when the path request failed", () => {
      expect(toGraphPathStatus(statusInput({ path: FAILED }))).toEqual({ kind: "error" });
    });

    it.each(ENDPOINT_KEYS)(
      "reports that checking the %s character failed after the search was submitted",
      (key) => {
        expect(toGraphPathStatus(statusInput({ endpoints: withEndpoint(key, FAILED) }))).toEqual({
          kind: "endpointError",
        });
      },
    );

    it.each(ENDPOINT_KEYS)(
      "reports that checking the %s character failed before the search was submitted",
      (key) => {
        expect(
          toGraphPathStatus(
            statusInput({
              endpoints: withEndpoint(key, FAILED),
              isSubmitted: false,
              path: pathQuery(undefined),
            }),
          ),
        ).toEqual({ kind: "endpointError" });
      },
    );

    it.each(HALF_FILLED)(
      "reports that checking the $filled character failed while the $emptyField field is empty",
      ({ filled, params }) => {
        expect(
          toGraphPathStatus(
            statusInput({
              endpoints: { ...IDLE_ENDPOINTS, [filled]: FAILED },
              params,
              path: pathQuery(undefined),
            }),
          ),
        ).toEqual({ kind: "endpointError" });
      },
    );

    it("reports that checking one character failed while the other is being checked again", () => {
      expect(
        toGraphPathStatus(statusInput({ endpoints: { from: FAILED_AND_REFETCHING, to: FAILED } })),
      ).toEqual({ kind: "endpointError" });
    });

    it.each(ENDPOINT_KEYS)("reports that the %s character is unavailable", (key) => {
      expect(
        toGraphPathStatus(statusInput({ endpoints: withEndpoint(key, ENDPOINT.unavailable) })),
      ).toEqual({ kind: "unavailable" });
    });
  });

  describe("finishing the search", () => {
    it("hands over the path it found", () => {
      expect(toGraphPathStatus(statusInput())).toEqual({ kind: "found", path: FOUND_PATH });
    });

    it.each([
      { kind: "notFound", searchLimited: false },
      { kind: "limited", searchLimited: true },
      { kind: "unknown", searchLimited: undefined },
    ])(
      "reports $kind when there is no path and searchLimited is $searchLimited",
      ({ kind, searchLimited }) => {
        expect(toGraphPathStatus(statusInput({ path: withoutPath(searchLimited) }))).toEqual({
          kind,
        });
      },
    );
  });

  describe("a book with too few visible characters", () => {
    it.each([
      { filled: "no field", params: PARAMS.none },
      { filled: "only the first field", params: PARAMS.onlyFrom },
      { filled: "only the second field", params: PARAMS.onlyTo },
    ])("says so when one character is visible and $filled is filled", ({ params }) => {
      expect(toGraphPathStatus(statusInput({ params, visibleCharacters: 1 }))).toEqual({
        kind: "tooFew",
      });
    });

    it("still shows the path when both characters are already chosen", () => {
      expect(toGraphPathStatus(statusInput({ visibleCharacters: 1 }))).toEqual({
        kind: "found",
        path: FOUND_PATH,
      });
    });

    it.each([
      { count: undefined, params: PARAMS.none, status: { kind: "start" } },
      {
        count: undefined,
        params: PARAMS.onlyFrom,
        status: { emptyField: "to", kind: "partial" },
      },
      { count: 2, params: PARAMS.none, status: { kind: "start" } },
    ])("does not say so when the visible count is $count", ({ count, params, status }) => {
      expect(
        toGraphPathStatus(
          statusInput({
            endpoints: withEndpoint("to", ENDPOINT.idle),
            params,
            visibleCharacters: count,
          }),
        ),
      ).toEqual(status);
    });
  });
});
