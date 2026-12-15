"use client";

import type { Nullable } from "@app/shared";

import { type Dispatch, type SetStateAction, useState } from "react";

export type FilterDraftController<T> = {
  applyDraft: () => void;
  canApply: boolean;
  canReset: boolean;
  changeOpen: (open: boolean) => void;
  draft: T;
  isDirty: boolean;
  isValid: boolean;
  open: boolean;
  patchDraft: (patch: Partial<T>) => void;
  resetDraft: () => void;
  setDraft: Dispatch<SetStateAction<T>>;
};

export type UseFilterDraftOptions<T> = {
  committed: T;
  defaults: T;
  isEqual: (a: T, b: T) => boolean;
  onApply: (draft: T) => void;
  scopeKey?: number | string;
  validate?: (draft: T) => boolean;
};

type DraftSnapshot<T> = {
  committed: T;
  scopeKey: FilterScopeKey;
};

type FilterScopeKey = number | string | undefined;

export function useFilterDraft<T extends object>({
  committed,
  defaults,
  isEqual,
  onApply,
  scopeKey,
  validate,
}: UseFilterDraftOptions<T>): FilterDraftController<T> {
  const [snapshot, setSnapshot] = useState<Nullable<DraftSnapshot<T>>>(null);
  const [draft, setDraft] = useState<T>(committed);

  function isCurrent(taken: DraftSnapshot<T>) {
    return taken.scopeKey === scopeKey && isEqual(taken.committed, committed);
  }

  const isStale = snapshot !== null && !isCurrent(snapshot);
  if (isStale) setSnapshot(null);

  const open = snapshot !== null && !isStale;
  const isDirty = !isEqual(draft, committed);
  const isValid = validate?.(draft) ?? true;

  function changeOpen(nextOpen: boolean) {
    if (!nextOpen) {
      setSnapshot(null);
      return;
    }
    if (open) return;
    setDraft(committed);
    setSnapshot({ committed, scopeKey });
  }

  function applyDraft() {
    if (snapshot === null) return;
    if (!isCurrent(snapshot)) {
      setSnapshot(null);
      return;
    }
    if (!isValid) return;
    if (isDirty) onApply(draft);
    setSnapshot(null);
  }

  return {
    applyDraft,
    canApply: isValid,
    canReset: !isEqual(draft, defaults),
    changeOpen,
    draft,
    isDirty,
    isValid,
    open,
    patchDraft: (patch) => setDraft((current) => ({ ...current, ...patch })),
    resetDraft: () => setDraft(defaults),
    setDraft,
  };
}
