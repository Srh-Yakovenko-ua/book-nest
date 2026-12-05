import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";

export const NETWORK_PANEL_STYLES = {
  groupIcon: {
    group: "bg-primary/10 text-primary",
    ungrouped: "bg-muted text-muted-foreground",
  },
  row: "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
  rowParts: {
    body: "flex min-w-0 flex-1 flex-col gap-0.5",
    chevron: "size-4 shrink-0 text-muted-foreground",
    context: "text-xs text-muted-foreground",
    icon: "flex size-8 shrink-0 items-center justify-center rounded-lg",
    list: "flex flex-col gap-0.5",
    name: "text-sm font-medium break-words",
  },
} as const satisfies {
  groupIcon: Record<NetworkBucketLabel["kind"], string>;
  row: string;
  rowParts: Record<"body" | "chevron" | "context" | "icon" | "list" | "name", string>;
};
