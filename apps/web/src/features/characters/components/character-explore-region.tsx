"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";
import { useRetryFocus } from "@/hooks/use-retry-focus";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";

import { CharacterExploreError } from "./character-explore-error";

export type CharacterExploreRegionProps = (
  { children: ReactNode; onRetry?: never } | { children?: never; onRetry: () => void }
) & {
  fallbackFocusRef?: RefObject<Nullable<HTMLElement>>;
};

export function CharacterExploreRegion({
  children,
  fallbackFocusRef,
  onRetry,
}: CharacterExploreRegionProps) {
  const regionRef = useRefocusWhenRemoved<HTMLDivElement>(() =>
    fallbackFocusRef?.current?.focus({ preventScroll: true }),
  );
  const { retryButtonRef, withRetryFocus } = useRetryFocus(regionRef);

  return (
    <div className={RETRY_FOCUS_RING.onTarget} ref={regionRef} tabIndex={-1}>
      {onRetry === undefined ? (
        children
      ) : (
        <CharacterExploreError onRetry={withRetryFocus(onRetry)} retryButtonRef={retryButtonRef} />
      )}
    </div>
  );
}
