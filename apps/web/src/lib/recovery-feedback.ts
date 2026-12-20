import type { Nullable, TrashEntityType } from "@app/shared";
import type { ReactNode } from "react";

import { milliseconds } from "date-fns";
import { createElement } from "react";
import { toast } from "sonner";

import { RecoveryToastAction } from "@/components/recovery-toast-action";
import { RecoveryTrashLink } from "@/components/recovery-trash-link";
import { getAuthBridge } from "@/lib/auth-bridge";
import { createLogger } from "@/lib/logger";

const logger = createLogger("recovery-feedback");

export const FEEDBACK_DURATION = {
  action: milliseconds({ seconds: 10 }),
  ordinary: milliseconds({ seconds: 4 }),
} as const;

const ACTION_TOAST_LIMIT = { queued: 3, shown: 3 } as const;

export type FeedbackMessage = {
  description?: string;
  title: string;
  tone: "error" | "info" | "success" | "warning";
};

export type RecoveryDurability =
  { entityType: TrashEntityType; fallback: FeedbackMessage; kind: "trash" } | { kind: "transient" };

export type RecoveryToastRequest = {
  action: {
    accessibleLabel: string;
    label: string;
    pendingTitle: string;
    run: () => Promise<FeedbackMessage>;
  };
  durability: RecoveryDurability;
  message: FeedbackMessage;
  targetKey: string;
};

type RecoveryEntry = {
  id: string;
  ownerId: string;
  phase: "armed" | "queued" | "running";
  request: RecoveryToastRequest;
};

type RecoveryRegistry = {
  entries: Map<string, RecoveryEntry>;
  latestByTarget: Map<string, string>;
  queue: string[];
  sequence: number;
  shown: Set<string>;
};

const recovery: RecoveryRegistry = {
  entries: new Map(),
  latestByTarget: new Map(),
  queue: [],
  sequence: 0,
  shown: new Set(),
};

export function clearRecoveryFeedback() {
  for (const id of recovery.entries.keys()) toast.dismiss(id);
  recovery.entries.clear();
  recovery.latestByTarget.clear();
  recovery.queue = [];
  recovery.shown.clear();
}

export function showRecoveryToast(request: RecoveryToastRequest): string {
  recovery.sequence += 1;
  const id = `recovery-${recovery.sequence}`;
  const ownerId = currentUserId();
  if (ownerId === null) {
    presentFeedback({ id, message: request.message });
    return id;
  }
  supersedePrevious(request.targetKey);
  const entry: RecoveryEntry = { id, ownerId, phase: "queued", request };
  recovery.entries.set(id, entry);
  recovery.latestByTarget.set(request.targetKey, id);
  admit(entry);
  return id;
}

export function showUnknownOutcome({
  description,
  title,
  toastId,
}: {
  description: string;
  title: string;
  toastId?: string;
}): number | string {
  return presentFeedback({ id: toastId, message: { description, title, tone: "warning" } });
}

function activate(id: string) {
  const entry = recovery.entries.get(id);
  if (entry?.phase !== "armed") return;
  if (currentUserId() !== entry.ownerId) {
    withdraw(id);
    return;
  }
  entry.phase = "running";
  recovery.shown.delete(id);
  const { action, message } = entry.request;
  toast.loading(action.pendingTitle, { action: undefined, description: message.description, id });
  admitQueued();
  void settle(entry);
}

function admit(entry: RecoveryEntry) {
  const { durability } = entry.request;
  if (durability.kind === "trash" && recovery.queue.length >= ACTION_TOAST_LIMIT.queued) {
    forget(entry.id);
    presentFeedback({
      action: createElement(RecoveryTrashLink, { entityType: durability.entityType }),
      id: entry.id,
      message: durability.fallback,
    });
    return;
  }
  recovery.queue.push(entry.id);
  admitQueued();
}

function admitQueued() {
  while (recovery.shown.size < ACTION_TOAST_LIMIT.shown) {
    const nextId = recovery.queue.shift();
    if (nextId === undefined) return;
    const entry = recovery.entries.get(nextId);
    if (entry === undefined) continue;
    if (currentUserId() !== entry.ownerId) {
      forget(nextId);
      continue;
    }
    show(entry);
  }
}

function currentUserId(): Nullable<string> {
  return getAuthBridge()?.getUserId() ?? null;
}

function forget(id: string) {
  const entry = recovery.entries.get(id);
  recovery.entries.delete(id);
  recovery.shown.delete(id);
  recovery.queue = recovery.queue.filter((queuedId) => queuedId !== id);
  if (entry === undefined) return;
  const { targetKey } = entry.request;
  if (recovery.latestByTarget.get(targetKey) === id) recovery.latestByTarget.delete(targetKey);
}

function presentFeedback({
  action,
  id,
  message,
}: {
  action?: ReactNode;
  id?: string;
  message: FeedbackMessage;
}) {
  return toast[message.tone](message.title, {
    action,
    description: message.description,
    duration: FEEDBACK_DURATION.ordinary,
    id,
  });
}

function release(id: string) {
  if (recovery.entries.get(id)?.phase !== "armed") return;
  forget(id);
  admitQueued();
}

async function settle(entry: RecoveryEntry) {
  const outcome = await entry.request.action.run().catch((error: unknown) => {
    logger.error("recovery action rejected", error);
    return null;
  });
  if (recovery.entries.get(entry.id) !== entry) return;
  if (currentUserId() !== entry.ownerId) return;
  forget(entry.id);
  if (outcome === null) {
    toast.dismiss(entry.id);
    return;
  }
  presentFeedback({ id: entry.id, message: outcome });
}

function show(entry: RecoveryEntry) {
  const { action, message } = entry.request;
  entry.phase = "armed";
  recovery.shown.add(entry.id);
  toast[message.tone](message.title, {
    action: createElement(RecoveryToastAction, {
      accessibleLabel: action.accessibleLabel,
      durationMs: FEEDBACK_DURATION.action,
      label: action.label,
      onActivate: () => activate(entry.id),
      onExpire: () => withdraw(entry.id),
    }),
    description: message.description,
    duration: Number.POSITIVE_INFINITY,
    id: entry.id,
    onDismiss: () => release(entry.id),
  });
}

function supersedePrevious(targetKey: string) {
  const previousId = recovery.latestByTarget.get(targetKey);
  if (previousId === undefined) return;
  const previous = recovery.entries.get(previousId);
  if (previous?.phase === "running") return;
  if (previous?.phase === "armed") toast.dismiss(previousId);
  forget(previousId);
}

function withdraw(id: string) {
  if (recovery.entries.get(id)?.phase !== "armed") return;
  toast.dismiss(id);
  release(id);
}
