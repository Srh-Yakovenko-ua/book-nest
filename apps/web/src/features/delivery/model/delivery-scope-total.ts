type ScopeTotalSources = {
  loadedCount: number | undefined;
  summaryTotal: number | undefined;
  unfilteredListTotal?: number;
};

export function deliveryScopeTotal({
  loadedCount,
  summaryTotal,
  unfilteredListTotal,
}: ScopeTotalSources): number | undefined {
  if (unfilteredListTotal !== undefined) return unfilteredListTotal;
  if (summaryTotal === 0 && loadedCount !== undefined && loadedCount > 0) return undefined;
  return summaryTotal;
}
