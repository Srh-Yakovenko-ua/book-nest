import type { FetchStatus, QueryStatus } from "@tanstack/react-query";

import { z } from "zod";

import type { CollectionPresence } from "@/lib/collection-presence";
import type { InfiniteScrollState } from "@/lib/infinite-scroll-state";

import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import { infiniteScrollStateOf } from "@/lib/infinite-scroll-state";

const ENTITY_ROUTE_ID = z.guid();

const IDLE_ACTIVITY = {
  allShown: false,
  canLoadMore: false,
  pagination: "none",
  paused: false,
  refetchFailed: false,
  update: "idle",
} as const satisfies ContentActivity;

export type ContentActivity = {
  allShown: boolean;
  canLoadMore: boolean;
  pagination: InfiniteScrollState;
  paused: boolean;
  refetchFailed: boolean;
  update: "idle" | "refreshing" | "updating-criteria";
};

export type ContentBase =
  | { kind: "empty"; reason: EmptyReason }
  | { kind: "error" }
  | { kind: "loading"; paused: boolean; reason: "criteria" | "initial" }
  | { kind: "ready" }
  | { kind: "restricted" }
  | { kind: "unavailable"; reason: "access" | "not-found" };

export type ContentQuerySource = {
  fetchStatus: FetchStatus;
  hasNextPage?: boolean;
  isEnabled?: boolean;
  isFetchingNextPage?: boolean;
  isFetchNextPageError?: boolean;
  isPlaceholderData: boolean;
  status: QueryStatus;
};

export type ContentRequest = {
  enabled: boolean;
  fetchStatus: FetchStatus;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  isFetchNextPageError?: boolean;
  isPlaceholderData: boolean;
  status: QueryStatus;
};

export type ContentSnapshot = {
  availability?: ContentAvailability;
  base: PresenceEvidence;
  context?: PresenceEvidence;
  criteria: { hasFilters: boolean; hasSearch: boolean };
  loadedCount: number | undefined;
  pageCount?: number;
  prerequisite?: "absent" | "error" | "pending";
  request: ContentRequest;
  restricted?: boolean;
  visibility?: ContentVisibility;
};

export type ContentVisibility = "hidden" | "partially-hidden" | "unknown" | "visible";

export type EmptyReason = "combined" | "contextual" | "filters" | "initial" | "neutral" | "search";

export type PresenceEvidence = "absent" | "present" | "unknown";

export type ResolvedContentState = { activity: ContentActivity; base: ContentBase };

export type RetryableQuery = {
  isLoadingError: boolean;
  isRefetchError: boolean;
  refetch: () => Promise<unknown>;
};

type ContentAvailability = "available" | "forbidden" | "not-found";

type EmptyEvidence = Pick<EmptyReasonInput, "base" | "context">;

type EmptyReasonInput = {
  base: PresenceEvidence;
  context?: PresenceEvidence;
  hasFilters: boolean;
  hasSearch: boolean;
  visibility?: ContentVisibility;
};

export function availabilityOf(error: unknown): ContentAvailability {
  if (isApiErrorStatus(error, HTTP_STATUS.notFound)) return "not-found";
  if (isApiErrorStatus(error, HTTP_STATUS.forbidden)) return "forbidden";
  return "available";
}

export function countEvidence(count: number | undefined): PresenceEvidence {
  if (count === undefined) return "unknown";
  return count > 0 ? "present" : "absent";
}

export function entityAvailabilityOf({
  error,
  id,
}: {
  error: unknown;
  id: string;
}): ContentAvailability {
  if (isApiErrorStatus(error, HTTP_STATUS.badRequest) && !ENTITY_ROUTE_ID.safeParse(id).success) {
    return "not-found";
  }
  return availabilityOf(error);
}

export function presenceEvidence(presence: CollectionPresence): PresenceEvidence {
  switch (presence.kind) {
    case "error":
    case "pending":
      return "unknown";
    case "ready":
      return countEvidence(presence.total);
    default:
      return assertNever(presence);
  }
}

export function resolveContentState(snapshot: ContentSnapshot): ResolvedContentState {
  const { availability = "available", loadedCount, request } = snapshot;

  if (availability === "not-found") return idleState({ kind: "unavailable", reason: "not-found" });
  if (availability === "forbidden") return idleState({ kind: "unavailable", reason: "access" });
  if (snapshot.restricted === true) return idleState({ kind: "restricted" });
  if (loadedCount === undefined) return idleState(baseWithoutData(snapshot));
  if (request.isPlaceholderData) return placeholderState({ loadedCount, request });

  const activity = currentActivity(snapshot);
  if (loadedCount > 0) return { activity, base: { kind: "ready" } };
  return { activity, base: emptyBase({ evidence: currentZeroEvidence(snapshot), snapshot }) };
}

export function resolveEmptyReason({
  base,
  context,
  hasFilters,
  hasSearch,
  visibility = "visible",
}: EmptyReasonInput): EmptyReason {
  if (visibility !== "visible") return "neutral";
  if (base === "absent") return "initial";
  if (context === "absent") return "contextual";
  if (hasSearch && hasFilters) return "combined";
  if (hasSearch) return "search";
  if (hasFilters) return "filters";
  return "neutral";
}

export function retryFailedQueries(queries: readonly RetryableQuery[]): void {
  for (const query of queries) {
    if (query.isLoadingError || query.isRefetchError) void query.refetch();
  }
}

export function summaryErrorOwner({
  listFailed,
  summaryFailed,
}: {
  listFailed: boolean;
  summaryFailed: boolean;
}): "collection" | "none" | "summary" {
  if (!summaryFailed) return "none";
  return listFailed ? "collection" : "summary";
}

export function toContentRequest({
  fetchStatus,
  hasNextPage,
  isEnabled = true,
  isFetchingNextPage,
  isFetchNextPageError,
  isPlaceholderData,
  status,
}: ContentQuerySource): ContentRequest {
  return {
    enabled: isEnabled,
    fetchStatus,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isPlaceholderData,
    status,
  };
}

function baseWithoutData(snapshot: ContentSnapshot): ContentBase {
  const { request } = snapshot;

  if (request.status === "error") return { kind: "error" };
  if (!request.enabled && request.status === "pending") return prerequisiteBase(snapshot);
  return loadingBase({ reason: "initial", request });
}

function confirmedZeroEvidence(snapshot: ContentSnapshot): EmptyEvidence {
  if (snapshot.context === undefined) return { base: "absent" };
  return { base: snapshot.base, context: "absent" };
}

function currentActivity({ pageCount = 1, request }: ContentSnapshot): ContentActivity {
  const {
    fetchStatus,
    hasNextPage,
    isFetchingNextPage = false,
    isFetchNextPageError = false,
    status,
  } = request;
  const pagination = infiniteScrollStateOf({
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  });

  return {
    allShown: pageCount > 1 && hasNextPage === false && pagination === "none",
    canLoadMore: hasNextPage === true && fetchStatus === "idle",
    pagination,
    paused: fetchStatus === "paused",
    refetchFailed: status === "error" && !isFetchNextPageError,
    update: fetchStatus === "fetching" && !isFetchingNextPage ? "refreshing" : "idle",
  };
}

function currentZeroEvidence(snapshot: ContentSnapshot): EmptyEvidence {
  const { hasFilters, hasSearch } = snapshot.criteria;

  if (hasFilters || hasSearch) return { base: snapshot.base, context: snapshot.context };
  return confirmedZeroEvidence(snapshot);
}

function emptyBase({
  evidence,
  snapshot,
}: {
  evidence: EmptyEvidence;
  snapshot: ContentSnapshot;
}): ContentBase {
  return {
    kind: "empty",
    reason: resolveEmptyReason({
      ...evidence,
      hasFilters: snapshot.criteria.hasFilters,
      hasSearch: snapshot.criteria.hasSearch,
      visibility: snapshot.visibility,
    }),
  };
}

function idleState(base: ContentBase): ResolvedContentState {
  return { activity: IDLE_ACTIVITY, base };
}

function loadingBase({
  reason,
  request,
}: {
  reason: "criteria" | "initial";
  request: ContentRequest;
}): ContentBase {
  return { kind: "loading", paused: request.fetchStatus === "paused", reason };
}

function placeholderState({
  loadedCount,
  request,
}: {
  loadedCount: number;
  request: ContentRequest;
}): ResolvedContentState {
  if (loadedCount > 0) {
    const paused = request.fetchStatus === "paused";
    return {
      activity: { ...IDLE_ACTIVITY, paused, update: "updating-criteria" },
      base: { kind: "ready" },
    };
  }
  return idleState(loadingBase({ reason: "criteria", request }));
}

function prerequisiteBase(snapshot: ContentSnapshot): ContentBase {
  const { prerequisite } = snapshot;

  switch (prerequisite) {
    case "absent":
      return emptyBase({ evidence: confirmedZeroEvidence(snapshot), snapshot });
    case "error":
    case undefined:
      return { kind: "error" };
    case "pending":
      return loadingBase({ reason: "initial", request: snapshot.request });
    default:
      return assertNever(prerequisite);
  }
}
