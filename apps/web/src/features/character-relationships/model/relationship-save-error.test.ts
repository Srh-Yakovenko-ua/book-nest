import { CHARACTER_RELATIONSHIP_ERROR_CODES } from "@app/shared";
import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/http-client";

import { toRelationshipSaveError } from "./relationship-save-error";

describe("toRelationshipSaveError", () => {
  it("reports a pair outside the chosen book as an invalid book context, not as a missing book", () => {
    const error = new ApiError(
      400,
      "Every character must appear in the selected book",
      undefined,
      CHARACTER_RELATIONSHIP_ERROR_CODES.bookContextInvalid,
    );

    expect(toRelationshipSaveError(error)).toEqual({
      field: "bookId",
      kind: "field",
      reason: "bookContextInvalid",
    });
  });

  it("reports a rule conflict with the findings the server sent", () => {
    const findings = [
      { relationshipId: "rel-parent", rule: "mutual_biological_parent", severity: "block" },
      { relationshipId: "rel-ancestor", rule: "mutual_parenthood", severity: "warning" },
    ];
    const error = new ApiError(409, "Rule conflict", undefined, "relationship_rule_conflict", {
      findings,
    });

    expect(toRelationshipSaveError(error)).toEqual({ findings, kind: "rules" });
  });

  it("reports a rule warning with the pair and cycle findings the server sent", () => {
    const findings = [
      { relationshipId: "rel-adoptive", rule: "mutual_parenthood", severity: "warning" },
      { relationshipId: null, rule: "lineage_cycle", severity: "warning" },
    ];
    const error = new ApiError(409, "Rule warning", undefined, "relationship_rule_warning", {
      findings,
    });

    expect(toRelationshipSaveError(error)).toEqual({ findings, kind: "rules" });
  });

  it("keeps a finding whose rule the server hid behind a type spoiler", () => {
    const findings = [{ relationshipId: "rel-hidden", rule: null, severity: "warning" }];
    const error = new ApiError(409, "Rule warning", undefined, "relationship_rule_warning", {
      findings,
    });

    expect(toRelationshipSaveError(error)).toEqual({ findings, kind: "rules" });
  });

  it.each<{ code: string; details: Record<string, unknown> | undefined; severity: string }>([
    { code: "relationship_rule_conflict", details: undefined, severity: "block" },
    { code: "relationship_rule_warning", details: { findings: [] }, severity: "warning" },
    {
      code: "relationship_rule_warning",
      details: {
        findings: [{ relationshipId: "rel-1", rule: "unknown_rule", severity: "warning" }],
      },
      severity: "warning",
    },
    {
      code: "relationship_rule_conflict",
      details: { findings: [{ relationshipId: "rel-1", rule: null, severity: "info" }] },
      severity: "block",
    },
  ])(
    "falls back to one generic $severity finding when $code details cannot be read",
    ({ code, details, severity }) => {
      const error = new ApiError(409, "Rule finding", undefined, code, details);

      expect(toRelationshipSaveError(error)).toEqual({
        findings: [{ relationshipId: null, rule: null, severity }],
        kind: "rules",
      });
    },
  );
});
