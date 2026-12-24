"use client";

import type { Nullable, TrashItemView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { FeedbackSession } from "@/lib/recovery-feedback";

import { assertNever } from "@/lib/assert-never";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import type { TrashRestoreFailure, TrashRowFailure } from "./restore-failure";

import { useRestoreTrashItem } from "../api/use-restore-trash-item";
import { classifyRestoreFailure } from "./restore-failure";
import { TRASH_ENTITY, trashItemKey } from "./trash-entity";

export type TrashRowStatus =
  { failure: TrashRowFailure; kind: "failed" } | { kind: "idle" } | { kind: "pending" };

const GONE_FAILURES = new Set<TrashRestoreFailure["kind"]>(["alreadyActive", "unavailable"]);

export function useTrashRestore({ onGone }: { onGone: (item: TrashItemView) => void }) {
  const t = useTranslations("trash.feedback");
  const tOutcome = useTranslations("common.outcome");
  const restoreItem = useRestoreTrashItem();
  const inFlightRef = useRef(new Set<string>());
  const [pendingKeys, setPendingKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [failures, setFailures] = useState<ReadonlyMap<string, TrashRowFailure>>(() => new Map());

  function statusOf(item: TrashItemView): TrashRowStatus {
    const key = trashItemKey(item);
    if (pendingKeys.has(key)) return { kind: "pending" };
    const failure = failures.get(key);
    return failure === undefined ? { kind: "idle" } : { failure, kind: "failed" };
  }

  async function restore(item: TrashItemView) {
    const key = trashItemKey(item);
    if (inFlightRef.current.has(key)) return;
    inFlightRef.current.add(key);
    setPendingKeys((current) => new Set(current).add(key));
    setFailures((current) => withoutKey(current, key));

    const session = captureFeedbackSession();
    const failure = await restoreItem
      .mutateAsync(item)
      .then((): Nullable<TrashRestoreFailure> => null, classifyRestoreFailure);

    inFlightRef.current.delete(key);
    setPendingKeys((current) => withoutSetKey(current, key));
    if (failure === null || GONE_FAILURES.has(failure.kind)) onGone(item);
    if (failure === null) {
      if (isFeedbackSessionCurrent(session)) announceRestored(item);
      return;
    }
    reportFailure({ failure, key, session });
  }

  function announceRestored(item: TrashItemView) {
    const description = TRASH_ENTITY[item.entityType].namedFeedback ? item.title : null;
    toast.success(t(`restored.${item.entityType}`), { description: description ?? undefined });
  }

  function reportFailure({
    failure,
    key,
    session,
  }: {
    failure: TrashRestoreFailure;
    key: string;
    session: FeedbackSession;
  }) {
    switch (failure.kind) {
      case "alreadyActive":
        if (isFeedbackSessionCurrent(session)) toast.info(t("alreadyActive"));
        return;
      case "conflict":
      case "parentInactive":
      case "rejected":
      case "stale":
        setFailures((current) => new Map(current).set(key, failure));
        return;
      case "unavailable":
        if (isFeedbackSessionCurrent(session)) toast.info(t("unavailable"));
        return;
      case "unknown":
        showUnknownOutcome({
          description: tOutcome("unknownDescription"),
          session,
          title: tOutcome("unknownTitle"),
        });
        return;
      default:
        assertNever(failure);
    }
  }

  return { restore, statusOf };
}

function withoutKey<T>(map: ReadonlyMap<string, T>, key: string): ReadonlyMap<string, T> {
  if (!map.has(key)) return map;
  const next = new Map(map);
  next.delete(key);
  return next;
}

function withoutSetKey(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(set);
  next.delete(key);
  return next;
}
