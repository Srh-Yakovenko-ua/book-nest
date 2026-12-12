import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/http-client";

import {
  isUnavailableContextError,
  resolveCharacterEditRequest,
} from "./character-details-context";

describe("resolveCharacterEditRequest", () => {
  it.each([
    { bookId: null, expected: { kind: "global" } },
    { bookId: "", expected: { kind: "invalid-book" } },
    { bookId: "   ", expected: { kind: "invalid-book" } },
    { bookId: "book-1", expected: { bookId: "book-1", kind: "book" } },
  ])("resolves bookId $bookId to $expected.kind", ({ bookId, expected }) => {
    expect(resolveCharacterEditRequest(bookId)).toEqual(expected);
  });
});

describe("isUnavailableContextError", () => {
  it.each([
    { error: new ApiError(400, "bad request"), expected: true },
    { error: new ApiError(403, "forbidden"), expected: true },
    { error: new ApiError(404, "not found"), expected: true },
    { error: new ApiError(401, "unauthorized"), expected: false },
    { error: new ApiError(409, "conflict"), expected: false },
    { error: new ApiError(500, "server error"), expected: false },
    { error: Object.assign(new Error("not found"), { status: 404 }), expected: false },
    { error: null, expected: false },
  ])("treats $error as unavailable: $expected", ({ error, expected }) => {
    expect(isUnavailableContextError(error)).toBe(expected);
  });
});
