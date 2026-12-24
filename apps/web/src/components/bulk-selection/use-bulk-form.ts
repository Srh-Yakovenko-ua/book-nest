"use client";

import { useRef, useState } from "react";

import type { SelectionCandidates } from "./selection-scope";

import { useSelectionScope } from "./selection-scope";

export type BulkFormDialogProps<Input> = {
  candidates: SelectionCandidates;
  onClose: () => void;
  onConfirm: (ids: readonly string[], input: Input) => Promise<boolean>;
};

export function useBulkForm({
  candidates,
  onDone,
}: {
  candidates: SelectionCandidates;
  onDone: () => void;
}) {
  const scope = useSelectionScope(candidates);
  const isRunningRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(run: (ids: readonly string[]) => Promise<boolean>) {
    if (scope.targetIds === null || isRunningRef.current) return;
    isRunningRef.current = true;
    setIsSubmitting(true);
    try {
      if (await run(scope.targetIds)) onDone();
    } finally {
      isRunningRef.current = false;
      setIsSubmitting(false);
    }
  }

  return { isSubmitting, scopeField: scope.field, submit, targetIds: scope.targetIds };
}
