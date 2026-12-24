"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { SelectionStore } from "@/lib/create-selection-store";
import type { FeedbackSession } from "@/lib/recovery-feedback";

import { classifyMutationError, HTTP_STATUS } from "@/lib/api-errors";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  linkSavedToast,
} from "@/lib/recovery-feedback";

import type { BulkItemResult, BulkOutcome } from "./operation-model";

import {
  countOutcomes,
  idsWithOutcome,
  mergeResults,
  partitionResults,
  resultsOf,
  retryableIds,
  settledIds,
  uniqueIds,
} from "./operation-model";

export type BulkOperationRequest = {
  announce?: (items: readonly BulkItemResult[], session: FeedbackSession) => boolean;
  excluded?: readonly BulkItemResult[];
  ids: readonly string[];
  isRejectionInline?: boolean;
  readBack: (ids: readonly string[]) => Promise<readonly BulkItemResult[]>;
  retry?: (ids: readonly string[]) => void;
  success: (count: number) => string;
  title: string;
  write: (ids: readonly string[]) => Promise<BulkWriteOutcome>;
};

export type BulkOperationRun = {
  isRejected: boolean;
  isStale: boolean;
  items: readonly BulkItemResult[];
};

export type BulkOperationState = {
  isChecking: boolean;
  items: readonly BulkItemResult[];
  request: BulkOperationRequest;
};

export type BulkWriteOutcome = {
  items: readonly BulkItemResult[];
  reference?: unknown;
};

type OperationToast = { hasReview: boolean; id: number | string };

type Owner = { generation: number; session: FeedbackSession };

const SUMMARY_ORDER = [
  "changed",
  "already",
  "skipped",
  "unavailable",
  "failed",
  "unknown",
] as const satisfies readonly BulkOutcome[];

export type BulkOperation = ReturnType<typeof useBulkOperation>;

export function useBulkOperation(store: Nullable<SelectionStore>) {
  const t = useTranslations("common.bulkSelection.result");
  const isRunningRef = useRef(false);
  const isMountedRef = useRef(true);
  const toastRef = useRef<Nullable<OperationToast>>(null);
  const ownerRef = useRef<Nullable<Owner>>(null);
  const unconfirmedIdsRef = useRef<readonly string[]>([]);
  const [isPending, setIsPending] = useState(false);
  const [isReviewOpen, setReviewOpen] = useState(false);
  const [state, setState] = useState<Nullable<BulkOperationState>>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (toastRef.current?.hasReview === true) dismissToast();
      const owner = ownerRef.current;
      if (owner !== null && store?.isOwner(owner.generation) === true) {
        store.prune(unconfirmedIdsRef.current);
      }
    };
  }, [store]);

  function captureOwner(): Owner {
    return {
      generation: store?.getState().generation ?? 0,
      session: captureFeedbackSession(),
    };
  }

  function canReport({ session }: Owner): boolean {
    const isCollectionOpen = store === null || store.getState().isAlive;
    return isMountedRef.current && isCollectionOpen && isFeedbackSessionCurrent(session);
  }

  function pruneOwned({ generation }: Owner, ids: readonly string[]) {
    if (store?.isOwner(generation) === true) store.prune(ids);
  }

  function dismissToast() {
    if (toastRef.current === null) return;
    toast.dismiss(toastRef.current.id);
    toastRef.current = null;
  }

  function hold() {
    if (isRunningRef.current) return false;
    isRunningRef.current = true;
    store?.setLocked(true);
    setIsPending(true);
    return true;
  }

  function release() {
    isRunningRef.current = false;
    store?.setLocked(false);
    setIsPending(false);
  }

  function summaryOf(items: readonly BulkItemResult[]): string {
    const counts = countOutcomes(items);
    return SUMMARY_ORDER.flatMap((outcome) =>
      counts[outcome] > 0 ? [t(outcome, { count: counts[outcome] })] : [],
    ).join(" · ");
  }

  function announceUnconfirmed(items: readonly BulkItemResult[]) {
    const id = toast.warning(t("unconfirmedTitle"), {
      action: { label: t("review"), onClick: () => setIsReviewOpen(true) },
      description: summaryOf(items),
      duration: Number.POSITIVE_INFINITY,
    });
    toastRef.current = { hasReview: true, id };
  }

  function setIsReviewOpen(isOpen: boolean) {
    setReviewOpen(isOpen);
    if (isOpen) {
      dismissToast();
      return;
    }
    const owner = ownerRef.current;
    if (state === null || owner === null || !canReport(owner)) return;
    if (countOutcomes(state.items).unknown > 0) announceUnconfirmed(state.items);
  }

  function announce({
    items,
    reference,
    request,
    session,
  }: BulkOperationState & Pick<BulkWriteOutcome, "reference"> & Pick<Owner, "session">) {
    if (request.announce?.(items, session) === true) return;
    const counts = countOutcomes(items);
    const total = items.length;
    if (counts.changed === total) {
      const id = toast.success(request.success(total));
      toastRef.current = { hasReview: false, id };
      linkSavedToast({ toastId: id, write: reference });
      return;
    }
    const isResolved = counts.already + counts.changed === total;
    const options = {
      action: isResolved ? undefined : { label: t("review"), onClick: () => setIsReviewOpen(true) },
      description: summaryOf(items),
    };
    if (counts.unknown > 0) {
      announceUnconfirmed(items);
      return;
    }
    if (counts.already === total) {
      toastRef.current = { hasReview: false, id: toast.info(t("allSatisfied")) };
      return;
    }
    if (counts.changed === 0) {
      toastRef.current = { hasReview: true, id: toast.info(t("noChange"), options) };
      return;
    }
    if (isResolved) {
      const id = toast.success(request.success(counts.changed), options);
      toastRef.current = { hasReview: false, id };
      linkSavedToast({ toastId: id, write: reference });
      return;
    }
    toastRef.current = { hasReview: true, id: toast.warning(t("partial"), options) };
  }

  async function writeOnce(
    request: BulkOperationRequest,
    ids: readonly string[],
  ): Promise<BulkWriteOutcome> {
    if (ids.length === 0) return { items: [] };
    try {
      const { items, reference } = await request.write(ids);
      return { items: partitionResults({ items, requestedIds: ids }), reference };
    } catch (error) {
      const failure = classifyMutationError(error);
      if (failure.kind === "unknown") {
        return { items: resultsOf(ids, { outcome: "unknown", proof: "unconfirmed" }) };
      }
      const isDeterministic =
        failure.error.status === HTTP_STATUS.badRequest ||
        failure.error.status === HTTP_STATUS.unprocessableEntity;
      return {
        items: resultsOf(ids, {
          isRetryable: !isDeterministic,
          outcome: "failed",
          proof: "response",
        }),
      };
    }
  }

  async function proveUnknown(request: BulkOperationRequest, items: readonly BulkItemResult[]) {
    const unknownIds = idsWithOutcome(items, "unknown");
    if (unknownIds.length === 0) return items;
    const proven = await request.readBack(unknownIds).catch(() => []);
    const requested = new Set(unknownIds);
    return mergeResults(
      items,
      proven.filter(({ id, outcome }) => requested.has(id) && outcome !== "unknown"),
    );
  }

  async function run(request: BulkOperationRequest): Promise<Nullable<BulkOperationRun>> {
    if (!hold()) return null;
    const owner = captureOwner();
    ownerRef.current = owner;
    unconfirmedIdsRef.current = [];
    dismissToast();
    setState(null);
    setReviewOpen(false);
    const excluded = request.excluded ?? [];
    const excludedIds = new Set(excluded.map(({ id }) => id));
    const requestedIds = uniqueIds(request.ids);
    const submittedIds = requestedIds.filter((id) => !excludedIds.has(id));
    try {
      const { items: written, reference } = await writeOnce(request, submittedIds);
      const isRejected =
        written.length > 0 &&
        written.every(({ outcome, proof }) => outcome === "failed" && proof === "response");
      if (!canReport(owner)) return { isRejected, isStale: true, items: written };
      const proven = await proveUnknown(request, written);
      const items = partitionResults({ items: [...proven, ...excluded], requestedIds });
      if (!canReport(owner)) return { isRejected, isStale: true, items };
      if (isRejected) {
        if (request.isRejectionInline !== true) toast.error(t("rejected"));
        return { isRejected, isStale: false, items };
      }
      pruneOwned(owner, settledIds(items));
      unconfirmedIdsRef.current = idsWithOutcome(items, "unknown");
      const next: BulkOperationState = { isChecking: false, items, request };
      setState(next);
      announce({ ...next, reference, session: owner.session });
      return { isRejected, isStale: false, items };
    } finally {
      release();
    }
  }

  async function check() {
    const owner = ownerRef.current;
    if (state === null || owner === null || state.isChecking || !canReport(owner)) return;
    setState({ ...state, isChecking: true });
    const items = await proveUnknown(state.request, state.items);
    if (ownerRef.current !== owner || !canReport(owner)) return;
    const checkedIds = new Set(idsWithOutcome(state.items, "unknown"));
    pruneOwned(
      owner,
      settledIds(items).filter((id) => checkedIds.has(id)),
    );
    unconfirmedIdsRef.current = idsWithOutcome(items, "unknown");
    if (toastRef.current !== null) {
      dismissToast();
      if (unconfirmedIdsRef.current.length > 0) announceUnconfirmed(items);
    }
    setState((current) =>
      current?.request === state.request ? { ...current, isChecking: false, items } : current,
    );
  }

  function retry() {
    if (state === null || ownerRef.current === null || !canReport(ownerRef.current)) return;
    const ids = retryableIds(state.items);
    if (ids.length === 0) return;
    setReviewOpen(false);
    if (state.request.retry !== undefined) {
      state.request.retry(ids);
      return;
    }
    void run({ ...state.request, excluded: undefined, ids });
  }

  return {
    check,
    isPending,
    isReviewOpen,
    retry,
    run,
    setIsReviewOpen,
    state,
  };
}
