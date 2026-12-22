import { CHARACTER_RELATIONSHIP_ERROR_CODES } from "@app/shared";
import { describe, expect, it } from "vitest";

import {
  buildEndpointPatch,
  resolveEditedEndpoints,
  resolvePatchedRoleLabels,
} from "./character-relationship-write.js";

const ALICE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAROL = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const STORED_EDGE = {
  sourceCharacterId: ALICE,
  sourceLabel: "Hunter",
  targetCharacterId: BOB,
  targetLabel: "Prey",
};

const NO_STORED_ROLES = { sourceLabel: null, targetLabel: null };

const STORED_ROLES = { sourceLabel: "Mentor", targetLabel: "Pupil" };

describe("resolvePatchedRoleLabels", () => {
  it("E02 returns every sent role with its display label and normalized key", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: NO_STORED_ROLES,
        input: { sourceLabel: "Mentor", targetLabel: "Young Apprentice" },
      }),
    ).toEqual([
      { label: "Mentor", normalizedLabel: "mentor" },
      { label: "Young Apprentice", normalizedLabel: "young apprentice" },
    ]);
  });

  it("ignores a side the patch does not send, even when that side has a stored role", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: { sourceLabel: null, targetLabel: "Pupil" },
        input: { sourceLabel: "Mentor" },
      }),
    ).toEqual([{ label: "Mentor", normalizedLabel: "mentor" }]);
  });

  it("E03 returns nothing when both sides are cleared with null", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: STORED_ROLES,
        input: { sourceLabel: null, targetLabel: null },
      }),
    ).toEqual([]);
  });

  it("E03 returns nothing when both sides are cleared with blank text", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: STORED_ROLES,
        input: { sourceLabel: "", targetLabel: " \t  " },
      }),
    ).toEqual([]);
  });

  it("E05 collapses inner and outer whitespace in the display label", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: NO_STORED_ROLES,
        input: { sourceLabel: "  Old \t  Mentor  " },
      }),
    ).toEqual([{ label: "Old Mentor", normalizedLabel: "old mentor" }]);
  });

  it("keeps a role of exactly 120 characters", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: NO_STORED_ROLES,
        input: { sourceLabel: "x".repeat(120) },
      }),
    ).toEqual([{ label: "x".repeat(120), normalizedLabel: "x".repeat(120) }]);
  });

  it("skips a role longer than 120 characters", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: NO_STORED_ROLES,
        input: { sourceLabel: "x".repeat(121) },
      }),
    ).toEqual([]);
  });

  it("measures the 120 character limit after collapsing whitespace", () => {
    const collapsed = `${"x".repeat(60)} ${"y".repeat(59)}`;

    expect(
      resolvePatchedRoleLabels({
        existing: NO_STORED_ROLES,
        input: { sourceLabel: `${"x".repeat(60)}${" ".repeat(10)}${"y".repeat(59)}` },
      }),
    ).toEqual([{ label: collapsed, normalizedLabel: collapsed }]);
  });

  it("returns nothing when both sides re-send their stored roles", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: STORED_ROLES,
        input: { sourceLabel: "Mentor", targetLabel: "Pupil" },
      }),
    ).toEqual([]);
  });

  it("treats a whitespace-only difference from the stored role as unchanged", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: { sourceLabel: "Old   Mentor", targetLabel: null },
        input: { sourceLabel: " Old Mentor " },
      }),
    ).toEqual([]);
  });

  it("compares each side with its own stored role, so swapped roles both count as changes", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: STORED_ROLES,
        input: { sourceLabel: "Pupil", targetLabel: "Mentor" },
      }),
    ).toEqual([
      { label: "Mentor", normalizedLabel: "mentor" },
      { label: "Pupil", normalizedLabel: "pupil" },
    ]);
  });

  it("E05 returns a case-only change of a stored role with the sent spelling", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: STORED_ROLES,
        input: { sourceLabel: "MENTOR" },
      }),
    ).toEqual([{ label: "MENTOR", normalizedLabel: "mentor" }]);
  });

  it("E05 returns one entry when both sides share a normalized key", () => {
    const patched = resolvePatchedRoleLabels({
      existing: NO_STORED_ROLES,
      input: { sourceLabel: "Twin", targetLabel: "  TWIN " },
    });

    expect(patched).toHaveLength(1);
    expect(patched[0]?.normalizedLabel).toBe("twin");
  });

  it("orders the entries by normalized key rather than by side", () => {
    expect(
      resolvePatchedRoleLabels({
        existing: NO_STORED_ROLES,
        input: { sourceLabel: "Pupil", targetLabel: "Mentor" },
      }),
    ).toEqual([
      { label: "Mentor", normalizedLabel: "mentor" },
      { label: "Pupil", normalizedLabel: "pupil" },
    ]);
  });
});

describe("resolveEditedEndpoints", () => {
  it("keeps the stored order and labels when no source is sent", () => {
    expect(resolveEditedEndpoints({ existing: STORED_EDGE, input: {} }).requested).toEqual(
      STORED_EDGE,
    );
  });

  it("moves each stored label with its character when the other participant becomes the source", () => {
    expect(
      resolveEditedEndpoints({ existing: STORED_EDGE, input: { sourceCharacterId: BOB } })
        .requested,
    ).toEqual({
      sourceCharacterId: BOB,
      sourceLabel: "Prey",
      targetCharacterId: ALICE,
      targetLabel: "Hunter",
    });
  });

  it("reads sent labels in the requested order and fills an omitted one from its own character", () => {
    expect(
      resolveEditedEndpoints({
        existing: STORED_EDGE,
        input: { sourceCharacterId: BOB, sourceLabel: "Stalker" },
      }).requested,
    ).toEqual({
      sourceCharacterId: BOB,
      sourceLabel: "Stalker",
      targetCharacterId: ALICE,
      targetLabel: "Hunter",
    });
  });

  it("rejects a source outside the stored pair", () => {
    expect(() =>
      resolveEditedEndpoints({ existing: STORED_EDGE, input: { sourceCharacterId: CAROL } }),
    ).toThrow(
      expect.objectContaining({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.validationFailed }),
    );
  });
});

describe("buildEndpointPatch", () => {
  it("writes both endpoints and labels when the direction changes", () => {
    const canonical = {
      sourceCharacterId: BOB,
      sourceLabel: "Prey",
      targetCharacterId: ALICE,
      targetLabel: "Hunter",
    };

    expect(
      buildEndpointPatch({
        canonical,
        existing: STORED_EDGE,
        identityChanged: true,
        input: { sourceCharacterId: BOB },
      }),
    ).toEqual(canonical);
  });

  it("aligns labels with the stored order when a symmetric edge keeps its endpoints", () => {
    expect(
      buildEndpointPatch({
        canonical: STORED_EDGE,
        existing: { sourceCharacterId: BOB },
        identityChanged: false,
        input: { sourceCharacterId: ALICE },
      }),
    ).toEqual({ sourceLabel: "Prey", targetLabel: "Hunter" });
  });
});
