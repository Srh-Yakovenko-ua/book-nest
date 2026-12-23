"use client";

import type { Nullable } from "@app/shared";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { z } from "zod";

const HISTORY_SENTINEL = {
  entryKeyStorageKey: "closeGuard:entryKey",
  key: "closeGuard",
} as const;

const historyGuarding: { guards: symbol[]; isReleasing: boolean } = {
  guards: [],
  isReleasing: false,
};

const historyStateSchema = z.record(z.string(), z.unknown()).catch({});

export type CloseGuardDraft = {
  isDirty: boolean;
  isPending: boolean;
  isUnresolved?: boolean;
};

export const CLEAN_CLOSE_GUARD_DRAFT: CloseGuardDraft = { isDirty: false, isPending: false };

type CloseGuard = {
  close: (exit?: () => void) => void;
  discardDialog: {
    isUnresolved: boolean;
    onCloseAutoFocus: (event: Event) => void;
    onConfirm: () => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
  };
  requestClose: () => void;
  requestExit: (exit: () => void) => void;
};

type CloseGuardOptions = CloseGuardDraft & {
  focusFallback: () => void;
  isOpen: boolean;
  onClose: () => void;
  onLeave?: () => void;
};

type DiscardReason = { exit: () => void; kind: "exit" } | { kind: "close" } | { kind: "history" };

type Exit = Nullable<() => void>;

export function useCloseGuard({
  focusFallback,
  isDirty,
  isOpen,
  isPending,
  isUnresolved = false,
  onClose,
  onLeave,
}: CloseGuardOptions): CloseGuard {
  const [discardReason, setDiscardReason] = useState<Nullable<DiscardReason>>(null);
  const focusBeforePromptRef = useRef<Nullable<HTMLElement>>(null);
  const isDraftDiscardedRef = useRef(false);
  const isHistoryArmedRef = useRef(false);
  const exitAfterReleaseRef = useRef<Exit>(null);
  const needsConfirmation = isDirty || isUnresolved;
  const isGuarding = isOpen && (needsConfirmation || isPending);

  function openPrompt(reason: DiscardReason) {
    setDiscardReason(reason);
    isDraftDiscardedRef.current = false;
    if (focusBeforePromptRef.current !== null) return;
    const focused = document.activeElement;
    focusBeforePromptRef.current =
      focused instanceof HTMLElement && focused !== document.body ? focused : null;
  }

  function returnFocusToDraft(event: Event) {
    event.preventDefault();
    const previous = focusBeforePromptRef.current;
    focusBeforePromptRef.current = null;
    if (isDraftDiscardedRef.current) return;
    if (previous?.isConnected) {
      previous.focus();
      return;
    }
    focusFallback();
  }

  function finishClose(exit: Exit) {
    const waitsForHistoryRelease = isHistoryArmedRef.current;
    exitAfterReleaseRef.current = waitsForHistoryRelease ? exit : null;
    onClose();
    if (!waitsForHistoryRelease) exit?.();
  }

  function exitOf(reason: Nullable<DiscardReason>): Exit {
    switch (reason?.kind) {
      case "exit":
        return reason.exit;
      case "history":
        return () => window.history.back();
      default:
        return onLeave ?? null;
    }
  }

  function requestLeave(reason: Exclude<DiscardReason, { kind: "history" }>) {
    if (isPending) return;
    if (needsConfirmation) {
      openPrompt(reason);
      return;
    }
    finishClose(exitOf(reason));
  }

  const confirmHistoryLeave = useEffectEvent(() => {
    pushHistorySentinel();
    if (!isPending) openPrompt({ kind: "history" });
  });

  useEffect(() => {
    if (!isGuarding) return;

    function warnBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [isGuarding]);

  useEffect(() => {
    if (!isGuarding) return;

    const guard = Symbol("closeGuard");
    const guardedPath = window.location.pathname;

    function interceptHistoryLeave() {
      if (historyGuarding.isReleasing || hasHistorySentinel()) return;
      if (historyGuarding.guards.at(-1) === guard) confirmHistoryLeave();
    }

    historyGuarding.guards.push(guard);
    if (!historyGuarding.isReleasing && !hasHistorySentinel()) pushHistorySentinel();
    isHistoryArmedRef.current = true;
    window.addEventListener("popstate", interceptHistoryLeave);

    return () => {
      window.removeEventListener("popstate", interceptHistoryLeave);
      historyGuarding.guards = historyGuarding.guards.filter((other) => other !== guard);
      isHistoryArmedRef.current = false;
      const exit = exitAfterReleaseRef.current;
      exitAfterReleaseRef.current = null;
      const isPageReplaced = window.location.pathname !== guardedPath;
      if (isPageReplaced) forgetSentinelEntryKey();
      if (isPageReplaced || historyGuarding.guards.length > 0 || !hasHistorySentinel()) {
        exit?.();
        return;
      }
      releaseHistorySentinel(exit);
    };
  }, [isGuarding]);

  return {
    close: (exit) => finishClose(exit ?? onLeave ?? null),
    discardDialog: {
      isUnresolved,
      onCloseAutoFocus: returnFocusToDraft,
      onConfirm: () => {
        const exit = exitOf(discardReason);
        isDraftDiscardedRef.current = true;
        setDiscardReason(null);
        finishClose(exit);
      },
      onOpenChange: (open) => {
        if (!open) setDiscardReason(null);
      },
      open: discardReason !== null,
    },
    requestClose: () => requestLeave({ kind: "close" }),
    requestExit: (exit) => requestLeave({ exit, kind: "exit" }),
  };
}

export function useReleaseOrphanedHistorySentinel() {
  const isReleasedRef = useRef(false);

  useEffect(() => {
    if (isReleasedRef.current || historyGuarding.guards.length > 0 || !hasHistorySentinel()) return;
    isReleasedRef.current = true;
    releaseHistorySentinel(null);
  }, []);
}

export function useReportCloseGuardDraft(
  onDraftChange: (draft: CloseGuardDraft) => void,
  { isDirty, isPending, isUnresolved = false }: CloseGuardDraft,
) {
  const reportDraft = useEffectEvent(onDraftChange);

  useEffect(() => {
    reportDraft({ isDirty, isPending, isUnresolved });
  }, [isDirty, isPending, isUnresolved]);

  useEffect(() => () => reportDraft(CLEAN_CLOSE_GUARD_DRAFT), []);
}

function currentHistoryEntryKey(): Nullable<string> {
  if (!("navigation" in window)) return null;
  return window.navigation.currentEntry?.key ?? null;
}

function forgetSentinelEntryKey() {
  try {
    window.sessionStorage.removeItem(HISTORY_SENTINEL.entryKeyStorageKey);
  } catch {
    return;
  }
}

function hasHistorySentinel(): boolean {
  if (historyStateSchema.parse(window.history.state)[HISTORY_SENTINEL.key] === true) return true;
  const entryKey = currentHistoryEntryKey();
  return entryKey !== null && entryKey === readSentinelEntryKey();
}

function pushHistorySentinel() {
  window.history.pushState(
    { ...historyStateSchema.parse(window.history.state), [HISTORY_SENTINEL.key]: true },
    "",
  );
  rememberSentinelEntryKey();
}

function readSentinelEntryKey(): Nullable<string> {
  try {
    return window.sessionStorage.getItem(HISTORY_SENTINEL.entryKeyStorageKey);
  } catch {
    return null;
  }
}

function releaseHistorySentinel(exit: Exit) {
  if (historyGuarding.isReleasing) {
    if (exit !== null) window.addEventListener("popstate", () => exit(), { once: true });
    return;
  }
  historyGuarding.isReleasing = true;
  window.addEventListener(
    "popstate",
    () => {
      historyGuarding.isReleasing = false;
      if (historyGuarding.guards.length > 0 && !hasHistorySentinel()) pushHistorySentinel();
      exit?.();
    },
    { once: true },
  );
  window.history.back();
}

function rememberSentinelEntryKey() {
  const entryKey = currentHistoryEntryKey();
  if (entryKey === null) return;
  try {
    window.sessionStorage.setItem(HISTORY_SENTINEL.entryKeyStorageKey, entryKey);
  } catch {
    return;
  }
}
