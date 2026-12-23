"use client";

import { useReleaseOrphanedHistorySentinel } from "@/hooks/use-close-guard";

export function HistorySentinelCleanup() {
  useReleaseOrphanedHistorySentinel();

  return null;
}
