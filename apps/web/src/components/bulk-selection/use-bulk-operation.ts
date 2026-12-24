"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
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
  hasForm?: boolean;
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

type OperationRecord = BulkOperationState & { key: number; owner: Owner };

type Owner = { generation: number; session: FeedbackSession };

type ToastId = number | string;

type WrittenBatch = BulkWriteOutcome & { isRefused?: boolean };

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
  const lastKeyRef = useRef(0);
  const reviewToastsRef = useRef(new Map<number, ToastId>());
  const summaryToastRef = useRef<Nullable<ToastId>>(null);
  const recordsRef = useRef<readonly OperationRecord[]>([]);
  const [isPending, setIsPending] = useState(false);
  const [records, setRecords] = useState<readonly OperationRecord[]>([]);
  const [reviewedKey, setReviewedKey] = useState<Nullable<number>>(null);

  const reviewed = records.find(
    ({ key, owner }) => key === reviewedKey && isFeedbackSessionCurrent(owner.session),
  );

  const dropFormerOwners = useEffectEvent(() => {
    keepRecords(({ owner }) => ownsSelection(owner));
  });

  useEffect(() => {
    isMountedRef.current = true;
    const reviewToasts = reviewToastsRef.current;
    const stopWatching = store?.subscribe(() => dropFormerOwners());
    return () => {
      isMountedRef.current = false;
      stopWatching?.();
      for (const id of reviewToasts.values()) toast.dismiss(id);
      reviewToasts.clear();
    };
  }, [store]);

  function captureOwner(): Owner {
    return {
      generation: store?.getState().generation ?? 0,
      session: captureFeedbackSession(),
    };
  }

  function ownsSelection({ generation, session }: Owner): boolean {
    return isFeedbackSessionCurrent(session) && (store === null || store.isOwner(generation));
  }

  function canReport(owner: Owner): boolean {
    return isMountedRef.current && ownsSelection(owner);
  }

  function pruneOwned(owner: Owner, ids: readonly string[]) {
    if (store !== null && ownsSelection(owner)) store.prune(ids);
  }

  function saveRecords(next: readonly OperationRecord[]) {
    recordsRef.current = next;
    setRecords(next);
  }

  function updateRecord(key: number, change: Partial<BulkOperationState>) {
    saveRecords(
      recordsRef.current.map((record) => (record.key === key ? { ...record, ...change } : record)),
    );
  }

  function keepRecords(isKept: (record: OperationRecord) => boolean) {
    const dropped = recordsRef.current.filter((record) => !isKept(record));
    if (dropped.length === 0) return;
    for (const { key } of dropped) dismissReviewToast(key);
    saveRecords(recordsRef.current.filter(isKept));
  }

  function liveRecord(key: number): OperationRecord | undefined {
    const record = recordsRef.current.find((entry) => entry.key === key);
    return record !== undefined && canReport(record.owner) ? record : undefined;
  }

  function dismissReviewToast(key: number) {
    const id = reviewToastsRef.current.get(key);
    if (id === undefined) return;
    reviewToastsRef.current.delete(key);
    toast.dismiss(id);
  }

  function dismissSummaryToast() {
    if (summaryToastRef.current === null) return;
    toast.dismiss(summaryToastRef.current);
    summaryToastRef.current = null;
  }

  function hold() {
    if (isRunningRef.current || store?.getState().isLocked === true) return false;
    isRunningRef.current = true;
    store?.setLocked(true);
    setIsPending(true);
    return true;
  }

  function release({ generation }: Owner) {
    isRunningRef.current = false;
    if (store?.getState().generation === generation) store.setLocked(false);
    setIsPending(false);
  }

  function summaryOf(items: readonly BulkItemResult[]): string {
    const counts = countOutcomes(items);
    return SUMMARY_ORDER.flatMap((outcome) =>
      counts[outcome] > 0 ? [t(outcome, { count: counts[outcome] })] : [],
    ).join(" · ");
  }

  function reviewAction(key: number) {
    return { label: t("review"), onClick: () => openReview(key) };
  }

  function announceUnconfirmed({ items, key }: Pick<OperationRecord, "items" | "key">) {
    const id = toast.warning(t("unconfirmedTitle"), {
      action: reviewAction(key),
      description: summaryOf(items),
      duration: Number.POSITIVE_INFINITY,
    });
    reviewToastsRef.current.set(key, id);
  }

  function openReview(key: number) {
    if (liveRecord(key) === undefined) return;
    dismissReviewToast(key);
    setReviewedKey(key);
  }

  function setIsReviewOpen(isOpen: boolean) {
    if (isOpen) {
      const shown =
        recordsRef.current.filter(({ items }) => countOutcomes(items).unknown > 0).at(-1) ??
        recordsRef.current.at(-1);
      if (shown !== undefined) openReview(shown.key);
      return;
    }
    setReviewedKey(null);
    const record = reviewed === undefined ? undefined : liveRecord(reviewed.key);
    if (record !== undefined && countOutcomes(record.items).unknown > 0) {
      announceUnconfirmed(record);
    }
  }

  function announceRejected({ items, key, request }: OperationRecord, isRefused: boolean) {
    if (request.isRejectionInline === true) return;
    const canRetryHere = request.hasForm !== true && retryableIds(items).length > 0;
    const id = toast.error(isRefused ? t("busy") : t("rejected"), {
      action: canRetryHere ? reviewAction(key) : undefined,
      description: (request.excluded ?? []).length > 0 ? summaryOf(items) : undefined,
    });
    if (canRetryHere) reviewToastsRef.current.set(key, id);
    else summaryToastRef.current = id;
  }

  function announce({ items, key, owner, request }: OperationRecord, reference: unknown) {
    if (request.announce?.(items, owner.session) === true) return;
    const counts = countOutcomes(items);
    const total = items.length;
    if (counts.changed === total) {
      const id = toast.success(request.success(total));
      summaryToastRef.current = id;
      linkSavedToast({ toastId: id, write: reference });
      return;
    }
    if (counts.unknown > 0) {
      announceUnconfirmed({ items, key });
      return;
    }
    if (counts.already === total) {
      summaryToastRef.current = toast.info(t("allSatisfied"));
      return;
    }
    const description = summaryOf(items);
    if (counts.already + counts.changed === total) {
      const id = toast.success(request.success(counts.changed), { description });
      summaryToastRef.current = id;
      linkSavedToast({ toastId: id, write: reference });
      return;
    }
    const options = { action: reviewAction(key), description };
    const id =
      counts.changed === 0
        ? toast.info(t("noChange"), options)
        : toast.warning(t("partial"), options);
    reviewToastsRef.current.set(key, id);
  }

  async function writeOnce(
    request: BulkOperationRequest,
    ids: readonly string[],
  ): Promise<WrittenBatch> {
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
      const isRefused = failure.error.status === HTTP_STATUS.locked;
      return {
        isRefused,
        items: resultsOf(ids, {
          isRetryable: !isDeterministic,
          outcome: "failed",
          proof: isRefused ? "not-attempted" : "response",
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
    const owner = captureOwner();
    if (!canReport(owner) || !hold()) return null;
    dismissSummaryToast();
    keepRecords(({ items }) => countOutcomes(items).unknown > 0);
    setReviewedKey(null);
    lastKeyRef.current += 1;
    const key = lastKeyRef.current;
    const excluded = request.excluded ?? [];
    const excludedIds = new Set(excluded.map(({ id }) => id));
    const requestedIds = uniqueIds(request.ids);
    const submittedIds = requestedIds.filter((id) => !excludedIds.has(id));
    try {
      const {
        isRefused = false,
        items: written,
        reference,
      } = await writeOnce(request, submittedIds);
      const isRejected = written.length > 0 && written.every(({ outcome }) => outcome === "failed");
      const proven = canReport(owner) ? await proveUnknown(request, written) : written;
      const items = partitionResults({ items: [...proven, ...excluded], requestedIds });
      pruneOwned(owner, settledIds(items));
      if (!canReport(owner)) return { isRejected, isStale: true, items };
      const record: OperationRecord = { isChecking: false, items, key, owner, request };
      saveRecords([...recordsRef.current, record]);
      if (isRejected) announceRejected(record, isRefused);
      else announce(record, reference);
      return { isRejected, isStale: false, items };
    } finally {
      release(owner);
    }
  }

  async function check() {
    const shown = reviewed ?? records.at(-1);
    const record = shown === undefined ? undefined : liveRecord(shown.key);
    if (record === undefined || record.isChecking) return;
    const { key, owner, request } = record;
    updateRecord(key, { isChecking: true });
    const items = await proveUnknown(request, record.items);
    if (liveRecord(key) === undefined) return;
    const checkedIds = new Set(idsWithOutcome(record.items, "unknown"));
    pruneOwned(
      owner,
      settledIds(items).filter((id) => checkedIds.has(id)),
    );
    updateRecord(key, { isChecking: false, items });
    if (!reviewToastsRef.current.has(key)) return;
    dismissReviewToast(key);
    if (countOutcomes(items).unknown > 0) announceUnconfirmed({ items, key });
  }

  function retry() {
    const shown = reviewed ?? records.at(-1);
    const record = shown === undefined ? undefined : liveRecord(shown.key);
    if (record === undefined) return;
    const ids = retryableIds(record.items);
    if (ids.length === 0) return;
    setReviewedKey(null);
    if (record.request.retry !== undefined) {
      record.request.retry(ids);
      return;
    }
    void run({ ...record.request, excluded: undefined, ids });
  }

  return {
    check,
    isPending,
    retry,
    review: reviewed ?? null,
    run,
    setIsReviewOpen,
    state: records.at(-1) ?? null,
    unresolvedIds: records.flatMap(({ items }) => idsWithOutcome(items, "unknown")),
  };
}
