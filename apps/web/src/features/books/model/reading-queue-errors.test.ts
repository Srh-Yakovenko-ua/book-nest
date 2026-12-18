import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/http-client";

import { isStaleQueueStart, queueAddFailure } from "./reading-queue-errors";

describe("queueAddFailure", () => {
  it.each([
    {
      error: new ApiError(409, "Conflict", undefined, "READING_QUEUE_ALREADY_QUEUED"),
      expected: "alreadyQueued",
      failure: "an already-queued code",
    },
    {
      error: new ApiError(422, "Unprocessable", undefined, "READING_QUEUE_CLOSED_STATUS"),
      expected: "closedStatus",
      failure: "a closed-status code",
    },
    {
      error: new ApiError(409, "Conflict", undefined, "READING_QUEUE_CLOSED_STATUS"),
      expected: "closedStatus",
      failure: "a conflict carrying the closed-status code",
    },
    {
      error: new ApiError(409, "Conflict", undefined, "READING_QUEUE_STALE_START"),
      expected: "failed",
      failure: "a conflict carrying the stale-start code",
    },
    {
      error: new ApiError(409, "Conflict"),
      expected: "alreadyQueued",
      failure: "a conflict without a code",
    },
    {
      error: new ApiError(400, "Bad request", undefined, "VALIDATION_FAILED"),
      expected: "failed",
      failure: "a request rejected with another code",
    },
    {
      error: new ApiError(500, "Server error"),
      expected: "failed",
      failure: "a server error",
    },
    {
      error: new TypeError("Failed to fetch"),
      expected: "failed",
      failure: "a network error",
    },
  ])("reports $expected for $failure", ({ error, expected }) => {
    expect(queueAddFailure(error)).toBe(expected);
  });
});

describe("isStaleQueueStart", () => {
  it.each([
    {
      error: new ApiError(409, "Conflict", undefined, "READING_QUEUE_STALE_START"),
      expected: true,
      failure: "a conflict carrying the stale-start code",
    },
    {
      error: new ApiError(409, "Conflict", undefined, "READING_QUEUE_ALREADY_QUEUED"),
      expected: false,
      failure: "a conflict carrying the already-queued code",
    },
    {
      error: new ApiError(409, "Conflict"),
      expected: false,
      failure: "a conflict without a code",
    },
    {
      error: new TypeError("Failed to fetch"),
      expected: false,
      failure: "a network error",
    },
  ])("answers $expected for $failure", ({ error, expected }) => {
    expect(isStaleQueueStart(error)).toBe(expected);
  });
});
