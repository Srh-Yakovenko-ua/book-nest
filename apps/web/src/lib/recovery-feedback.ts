import type { Nullable, TrashEntityType } from "@app/shared";
import type { ReactNode } from "react";

import { milliseconds } from "date-fns";
import { createElement } from "react";
import { toast } from "sonner";

import { RecoveryToastAction } from "@/components/recovery-toast-action";
import { RecoveryTrashLink } from "@/components/recovery-trash-link";
import { captureSession, isCurrentSession, type SessionScope } from "@/lib/auth-bridge";
import { createLogger } from "@/lib/logger";

const logger = createLogger("recovery-feedback");

export const FEEDBACK_DURATION = {
  action: milliseconds({ seconds: 10 }),
  ordinary: milliseconds({ seconds: 4 }),
} as const;

const ACTION_TOAST_LIMIT = {
  get capacity() {
    return this.queued + this.shown;
  },
  queued: 3,
  shown: 3,
} as const;

export type FeedbackMessage = {
  description?: string;
  title: string;
  tone: "error" | "info" | "success" | "warning";
  write?: unknown;
};

export type FeedbackSession = {
  readonly epoch: number;
  readonly scope: SessionScope;
};

export type RecoveryDurability =
  | { entityType: TrashEntityType; fallback: FeedbackMessage; kind: "trash" }
  | { kind: "transient"; reservation: TransientRecoveryReservation };

export type RecoveryToastRequest = {
  action: {
    accessibleLabel: string;
    label: string;
    pendingTitle: string;
    run: () => Promise<FeedbackMessage>;
  };
  durability: RecoveryDurability;
  message: FeedbackMessage;
  session: FeedbackSession;
  targetKey: string;
};

export type TransientRecoveryReservation = {
  readonly release: () => void;
};

type RecoveryEntry = {
  id: string;
  phase: "armed" | "queued" | "running";
  request: RecoveryToastRequest;
};

type RecoveryRegistry = {
  entries: Map<string, RecoveryEntry>;
  epoch: number;
  latestByTarget: Map<string, string>;
  queue: string[];
  reserved: Set<TransientRecoveryReservation>;
  sequence: number;
  shown: Set<string>;
};

type ToastId = number | string;

type TrashDurability = Extract<RecoveryDurability, { kind: "trash" }>;

const recovery: RecoveryRegistry = {
  entries: new Map(),
  epoch: 0,
  latestByTarget: new Map(),
  queue: [],
  reserved: new Set(),
  sequence: 0,
  shown: new Set(),
};

const savedToastIds = new WeakMap<object, ToastId>();

export function captureFeedbackSession(): FeedbackSession {
  return { epoch: recovery.epoch, scope: captureSession() };
}

export function clearRecoveryFeedback() {
  for (const id of recovery.entries.keys()) toast.dismiss(id);
  recovery.entries.clear();
  recovery.epoch += 1;
  recovery.latestByTarget.clear();
  recovery.queue = [];
  recovery.reserved.clear();
  recovery.shown.clear();
}

export function dismissSavedToast(write: unknown) {
  if (!isWriteReference(write)) return;
  const toastId = savedToastIds.get(write);
  if (toastId === undefined) return;
  savedToastIds.delete(write);
  setTimeout(() => toast.dismiss(toastId));
}

export function isFeedbackSessionCurrent(session: FeedbackSession): boolean {
  return session.epoch === recovery.epoch && isCurrentSession(session.scope);
}

export function linkSavedToast({ toastId, write }: { toastId: ToastId; write: unknown }) {
  if (isWriteReference(write)) savedToastIds.set(write, toastId);
}

export function reserveTransientRecovery(
  session: FeedbackSession,
): Nullable<TransientRecoveryReservation> {
  if (!isFeedbackSessionCurrent(session)) return null;
  if (!hasActionableRoom() && !fallBackNewestQueuedTrashEntry()) return null;
  const reservation: TransientRecoveryReservation = {
    release: () => {
      recovery.reserved.delete(reservation);
    },
  };
  recovery.reserved.add(reservation);
  return reservation;
}

export function showRecoveryCapacityReached(title: string) {
  presentFeedback({ message: { title, tone: "warning" } });
}

export function showRecoveryToast(request: RecoveryToastRequest): Nullable<string> {
  const { durability, message, session, targetKey } = request;
  if (!isFeedbackSessionCurrent(session)) return null;
  recovery.sequence += 1;
  const id = `recovery-${recovery.sequence}`;
  const holdsSlot = consumeSlot(durability);
  if (session.scope.userId === null || !holdsSlot) {
    presentFeedback({ id, message });
    return id;
  }
  supersedePrevious(targetKey);
  const entry: RecoveryEntry = { id, phase: "queued", request };
  recovery.entries.set(id, entry);
  recovery.latestByTarget.set(targetKey, id);
  admit(entry);
  return id;
}

export function showTrashFallback({
  entityType,
  message,
  session,
}: {
  entityType: TrashEntityType;
  message: FeedbackMessage;
  session: FeedbackSession;
}) {
  if (!isFeedbackSessionCurrent(session)) return;
  presentTrashFallback({ entityType, message });
}

export function showUnknownOutcome({
  description,
  session,
  title,
  toastId,
}: {
  description: string;
  session: FeedbackSession;
  title: string;
  toastId?: string;
}): Nullable<number | string> {
  if (!isFeedbackSessionCurrent(session)) return null;
  return presentFeedback({ id: toastId, message: { description, title, tone: "warning" } });
}

function activate(id: string) {
  const entry = recovery.entries.get(id);
  if (entry?.phase !== "armed") return;
  if (!isFeedbackSessionCurrent(entry.request.session)) {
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
  if (durability.kind === "trash" && !hasActionableRoom()) {
    fallBackToTrash({ durability, id: entry.id });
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
    if (!isFeedbackSessionCurrent(entry.request.session)) {
      forget(nextId);
      continue;
    }
    show(entry);
  }
}

function consumeSlot(durability: RecoveryDurability): boolean {
  if (durability.kind === "trash") return true;
  return recovery.reserved.delete(durability.reservation);
}

function fallBackNewestQueuedTrashEntry(): boolean {
  for (const id of [...recovery.queue].reverse()) {
    const durability = recovery.entries.get(id)?.request.durability;
    if (durability?.kind !== "trash") continue;
    fallBackToTrash({ durability, id });
    return true;
  }
  return false;
}

function fallBackToTrash({ durability, id }: { durability: TrashDurability; id: string }) {
  forget(id);
  presentTrashFallback({ entityType: durability.entityType, id, message: durability.fallback });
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

function hasActionableRoom(): boolean {
  const live = recovery.shown.size + recovery.queue.length + recovery.reserved.size;
  return live < ACTION_TOAST_LIMIT.capacity;
}

function isWriteReference(write: unknown): write is object {
  return typeof write === "object" && write !== null;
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
    duration: action === undefined ? FEEDBACK_DURATION.ordinary : FEEDBACK_DURATION.action,
    id,
  });
}

function presentTrashFallback({
  entityType,
  id,
  message,
}: {
  entityType: TrashEntityType;
  id?: string;
  message: FeedbackMessage;
}) {
  presentFeedback({ action: createElement(RecoveryTrashLink, { entityType }), id, message });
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
  if (!isFeedbackSessionCurrent(entry.request.session)) return;
  forget(entry.id);
  if (outcome === null) {
    toast.dismiss(entry.id);
    return;
  }
  const toastId = presentFeedback({ id: entry.id, message: outcome });
  linkSavedToast({ toastId, write: outcome.write });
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
