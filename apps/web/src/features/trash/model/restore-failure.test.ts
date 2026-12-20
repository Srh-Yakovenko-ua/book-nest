import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ApiError } from "@/lib/http-client";

import { classifyRestoreFailure, TrashRestoreTargetError } from "./restore-failure";

function codedError(status: number, code: string): ApiError {
  return new ApiError(status, "restore failed", undefined, code);
}

function schemaMismatchError(): unknown {
  const result = z.object({ restored: z.boolean() }).safeParse({ restored: "yes" });
  return result.success ? undefined : result.error;
}

describe("classifyRestoreFailure", () => {
  it.each([
    ["trash_restore_already_active", 409, { kind: "alreadyActive" }],
    ["trash_restore_stale", 409, { kind: "stale" }],
    ["trash_restore_name_conflict", 409, { kind: "conflict", reason: "name" }],
    ["timeline_duplicate_name", 409, { kind: "conflict", reason: "name" }],
    ["book_series_part_number_taken", 409, { kind: "conflict", reason: "seriesSlot" }],
    ["trash_restore_parent_inactive", 409, { kind: "parentInactive" }],
    ["trash_restore_unavailable", 404, { kind: "unavailable" }],
  ])("maps the %s code to its failure", (code, status, expected) => {
    expect(classifyRestoreFailure(codedError(status, code))).toEqual(expected);
  });

  it("treats a 404 without a code as an unavailable item", () => {
    expect(classifyRestoreFailure(new ApiError(404, "not found"))).toEqual({
      kind: "unavailable",
    });
  });

  it.each([
    ["a 403", new ApiError(403, "forbidden")],
    ["a 422", new ApiError(422, "invalid")],
    ["a 409 with an unrelated code", codedError(409, "PUBLISHER_DUPLICATE_NAME")],
    ["a quote with no restorable parent", new TrashRestoreTargetError()],
  ])("treats %s as a rejection", (_label, error) => {
    expect(classifyRestoreFailure(error)).toEqual({ kind: "rejected" });
  });

  it.each([
    ["a 408", new ApiError(408, "timeout")],
    ["a 500", new ApiError(500, "server error")],
    ["a 502", new ApiError(502, "bad gateway")],
    ["a 503", new ApiError(503, "unavailable")],
    ["a 5xx carrying a restore code", codedError(500, "trash_restore_stale")],
    ["a network TypeError", new TypeError("Failed to fetch")],
    ["a response ZodError", schemaMismatchError()],
  ])("treats %s as an unknown outcome", (_label, error) => {
    expect(classifyRestoreFailure(error)).toEqual({ kind: "unknown" });
  });
});
