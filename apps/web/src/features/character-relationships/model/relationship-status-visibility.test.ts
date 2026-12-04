import type { Nullable, RelationshipBookStateStatus, RelationshipType } from "@app/shared";

import { describe, expect, it } from "vitest";

import { toVisibleRelationshipStatus } from "./relationship-status-visibility";

const KEPT_STATUSES = ["ended", "unknown", "hidden"] as const;

describe("toVisibleRelationshipStatus", () => {
  it.each<RelationshipType>([
    "biological_parent_of",
    "biological_child_of",
    "sibling_of",
    "half_sibling_of",
    "twin_of",
    "ancestor_of",
    "descendant_of",
  ])("hides the active status of %s", (type) => {
    expect(toVisibleRelationshipStatus({ status: "active", type, typeHidden: false })).toBeNull();
  });

  it.each<RelationshipType>([
    "adoptive_parent_of",
    "step_parent_of",
    "guardian_of",
    "spouse_of",
    "ally_of",
  ])("keeps the active status of %s", (type) => {
    expect(toVisibleRelationshipStatus({ status: "active", type, typeHidden: false })).toBe(
      "active",
    );
  });

  it.each<{ status: RelationshipBookStateStatus; type: RelationshipType }>(
    (["biological_parent_of", "twin_of", "spouse_of", "ally_of"] as const).flatMap((type) =>
      KEPT_STATUSES.map((status) => ({ status, type })),
    ),
  )("keeps the $status status of $type", ({ status, type }) => {
    expect(toVisibleRelationshipStatus({ status, type, typeHidden: false })).toBe(status);
  });

  it.each<Nullable<RelationshipType>>(["biological_parent_of", "spouse_of", null])(
    "leaves a missing status missing for %s",
    (type) => {
      expect(toVisibleRelationshipStatus({ status: null, type, typeHidden: false })).toBeNull();
    },
  );

  it("passes the active status through when the type is hidden", () => {
    expect(
      toVisibleRelationshipStatus({
        status: "active",
        type: "biological_parent_of",
        typeHidden: true,
      }),
    ).toBe("active");
  });

  it("passes the active status through when the type is unknown", () => {
    expect(toVisibleRelationshipStatus({ status: "active", type: null, typeHidden: false })).toBe(
      "active",
    );
  });
});
