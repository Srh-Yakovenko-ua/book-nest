import { PUBLISHER_NAME_ERROR_CODES, TIMELINE_ERROR_CODES } from "@app/shared";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  classifyMutationError,
  getErrorMessage,
  HTTP_STATUS,
  isApiErrorCode,
  isApiErrorStatus,
} from "./api-errors";
import { SessionSupersededError } from "./auth-bridge";
import { ApiError, RequestTimeoutError } from "./http-client";

const duplicateNameError = new ApiError(
  409,
  "duplicate",
  undefined,
  PUBLISHER_NAME_ERROR_CODES.duplicateName,
);

const lookalikeError = Object.assign(new Error("duplicate"), {
  code: PUBLISHER_NAME_ERROR_CODES.duplicateName,
  status: 409,
});

describe("isApiErrorCode", () => {
  it("matches an API error that carries the code", () => {
    expect(isApiErrorCode(duplicateNameError, "PUBLISHER_DUPLICATE_NAME")).toBe(true);
  });

  it("rejects an API error that carries another code", () => {
    expect(isApiErrorCode(duplicateNameError, TIMELINE_ERROR_CODES.reorderConflict)).toBe(false);
  });

  it("rejects an API error of the same status that carries no code", () => {
    expect(
      isApiErrorCode(new ApiError(409, "conflict"), PUBLISHER_NAME_ERROR_CODES.duplicateName),
    ).toBe(false);
  });

  it.each([
    ["a plain error with the same code", lookalikeError],
    ["a string", "PUBLISHER_DUPLICATE_NAME"],
    ["undefined", undefined],
  ])("rejects %s", (_label, error) => {
    expect(isApiErrorCode(error, PUBLISHER_NAME_ERROR_CODES.duplicateName)).toBe(false);
  });
});

describe("isApiErrorStatus", () => {
  it("matches an API error with the status", () => {
    expect(isApiErrorStatus(new ApiError(409, "conflict"), HTTP_STATUS.conflict)).toBe(true);
  });

  it("rejects an API error with another status", () => {
    expect(isApiErrorStatus(new ApiError(422, "invalid"), HTTP_STATUS.conflict)).toBe(false);
  });

  it.each([
    ["a plain error with the same status", lookalikeError],
    ["a string", "409"],
    ["undefined", undefined],
  ])("rejects %s", (_label, error) => {
    expect(isApiErrorStatus(error, HTTP_STATUS.conflict)).toBe(false);
  });
});

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

function malformedJsonError(): unknown {
  try {
    JSON.parse("{not json");
  } catch (error) {
    return error;
  }
  return undefined;
}

function schemaMismatchError(): unknown {
  const result = z.object({ id: z.string() }).safeParse({ id: 7 });
  return result.success ? undefined : result.error;
}

describe("classifyMutationError", () => {
  it.each([
    ["400 without a code", new ApiError(400, "bad request")],
    ["400 with a code", new ApiError(400, "bad request", undefined, "BOOK_INVALID")],
    ["409 without a code", new ApiError(409, "conflict")],
    ["409 with a code", duplicateNameError],
    ["422 without a code", new ApiError(422, "invalid")],
    ["422 with a code", new ApiError(422, "invalid", undefined, "trash_restore_stale")],
    ["429 without a code", new ApiError(429, "slow down")],
    ["429 with a code", new ApiError(429, "slow down", undefined, "RATE_LIMITED")],
  ])("classifies %s as a definitive rejection", (_label, error) => {
    expect(classifyMutationError(error)).toEqual({ error, kind: "rejected" });
  });

  it.each([
    ["a 408 timeout", new ApiError(408, "timeout")],
    ["a 500", new ApiError(500, "server error")],
    ["a 502", new ApiError(502, "bad gateway")],
    ["a 503", new ApiError(503, "unavailable")],
    ["a network TypeError", new TypeError("Failed to fetch")],
    ["an AbortError", abortError()],
    ["a malformed JSON SyntaxError", malformedJsonError()],
    ["a response schema ZodError", schemaMismatchError()],
  ])("classifies %s as an unknown outcome", (_label, error) => {
    expect(classifyMutationError(error)).toEqual({ error, kind: "unknown" });
  });

  it("keeps a 409 that only looks like an API error unknown", () => {
    expect(classifyMutationError(lookalikeError).kind).toBe("unknown");
  });
});

describe("a mutation cut off by its deadline", () => {
  it("has an unknown outcome", () => {
    const error = new RequestTimeoutError();

    expect(classifyMutationError(error)).toEqual({ error, kind: "unknown" });
  });
});

describe("getErrorMessage", () => {
  it.each([
    { error: new RequestTimeoutError(), kind: "a timeout" },
    { error: new SessionSupersededError(), kind: "an ended session" },
  ])("uses the caller's own text for $kind", ({ error }) => {
    expect(getErrorMessage(error, "Could not save")).toBe("Could not save");
  });
});
