import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";

export const NETWORK_PANEL_STYLES = {
  groupIcon: {
    group: "bg-primary/10 text-primary",
    ungrouped: "bg-muted text-muted-foreground",
  },
  row: "flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card px-2.5 py-1.5 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
} as const satisfies {
  groupIcon: Record<NetworkBucketLabel["kind"], string>;
  row: string;
};
