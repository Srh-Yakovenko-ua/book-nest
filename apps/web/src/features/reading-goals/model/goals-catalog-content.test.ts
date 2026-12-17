import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CollectionPresence } from "@/lib/collection-presence";
import type { ContentRequest } from "@/lib/content-state";

import { presenceEvidence, resolveContentState } from "@/lib/content-state";

import type { GoalsCatalogContent } from "./goals-catalog-content";
import type { GoalsStatus } from "./goals-query";

import { resolveGoalsCatalogContent } from "./goals-catalog-content";
import { makeReadingGoalListItem } from "./reading-goals.fixtures";

const SETTLED_REQUEST = {
  enabled: true,
  fetchStatus: "idle",
  hasNextPage: false,
  isFetchingNextPage: false,
  isFetchNextPageError: false,
  isPlaceholderData: false,
  status: "success",
} as const satisfies ContentRequest;

const PRESENCE = {
  absent: { kind: "ready", total: 0 },
  error: { kind: "error", retry: () => undefined },
  pending: { kind: "pending" },
  present: { kind: "ready", total: 1 },
} as const satisfies Record<string, CollectionPresence>;

function contentFor({
  loadedCount = 0,
  presence,
  request = SETTLED_REQUEST,
  status,
}: {
  loadedCount?: number;
  presence: CollectionPresence;
  request?: ContentRequest;
  status: Nullable<GoalsStatus>;
}): GoalsCatalogContent {
  const goals = Array.from({ length: loadedCount }, (_, index) =>
    makeReadingGoalListItem({ id: `goal-${index}` }),
  );
  return resolveGoalsCatalogContent({
    goals,
    presence,
    state: resolveContentState({
      base: presenceEvidence(presence),
      criteria: { hasFilters: status !== null, hasSearch: false },
      loadedCount: request.status === "error" ? undefined : loadedCount,
      pageCount: 1,
      request,
    }),
    status,
  });
}

describe("resolveGoalsCatalogContent", () => {
  it("waits for the presence check before naming an empty status, without the first-goal onboarding", () => {
    expect(contentFor({ presence: PRESENCE.pending, status: "archived" })).toEqual({
      kind: "loading",
    });
  });

  it("treats a failed presence check as an empty status, not as an account without goals", () => {
    expect(contentFor({ presence: PRESENCE.error, status: "archived" })).toEqual({
      kind: "filtered-empty",
      status: "archived",
    });
  });

  it("tells an account without goals apart from an empty status", () => {
    expect(contentFor({ presence: PRESENCE.absent, status: "completed" })).toEqual({
      kind: "no-goals-filtered",
      status: "completed",
    });
    expect(contentFor({ presence: PRESENCE.present, status: "completed" })).toEqual({
      kind: "filtered-empty",
      status: "completed",
    });
  });

  it.each([PRESENCE.pending, PRESENCE.error, PRESENCE.present])(
    "trusts an empty unfiltered answer for the first-goal onboarding over a $kind presence",
    (presence) => {
      expect(contentFor({ presence, status: null })).toEqual({ kind: "empty" });
    },
  );

  it("reports a failed first load as an error, not as an empty catalog", () => {
    expect(
      contentFor({
        presence: PRESENCE.absent,
        request: { ...SETTLED_REQUEST, status: "error" },
        status: null,
      }),
    ).toEqual({ kind: "error" });
  });

  it("lists loaded goals with the pagination activity of the core", () => {
    const content = contentFor({
      loadedCount: 2,
      presence: PRESENCE.pending,
      request: { ...SETTLED_REQUEST, hasNextPage: true },
      status: null,
    });

    expect(content).toMatchObject({
      activity: { allShown: false, canLoadMore: true, pagination: "idle" },
      goals: [{ id: "goal-0" }, { id: "goal-1" }],
      kind: "goals",
    });
  });
});
