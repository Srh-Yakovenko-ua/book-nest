import type { Nullable } from "@app/shared";

import { cn } from "@/lib/utils";

import { toGraphGenealogyHouseTone } from "./graph-genealogy-tones";

export function GraphGenealogyBranchDot({ tone }: { tone: Nullable<number> }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-2.5 shrink-0 rounded-full",
        tone === null ? "bg-muted-foreground/50" : toGraphGenealogyHouseTone(tone).dot,
      )}
    />
  );
}
