import type { ResolvedContentState } from "@/lib/content-state";

import { collectionChrome } from "@/lib/collection-chrome";

export type RosterToolbar = "hidden" | "loading" | "ready";

type RosterToolbarInput = {
  baseTotal: number | undefined;
  hasActiveCriteria: boolean;
  state: ResolvedContentState;
};

export function rosterToolbarOf({
  baseTotal,
  hasActiveCriteria,
  state,
}: RosterToolbarInput): RosterToolbar {
  const isConfirmedEmpty = state.base.kind === "empty" && !hasActiveCriteria;
  const chrome = collectionChrome({
    baseTotal: isConfirmedEmpty ? 0 : baseTotal,
    hasQuery: hasActiveCriteria,
    initialError: state.base.kind === "error",
  });

  if (!chrome.showTools) return "hidden";
  const isBaseUnknown = baseTotal === undefined && state.base.kind === "loading";
  return isBaseUnknown && !hasActiveCriteria ? "loading" : "ready";
}
