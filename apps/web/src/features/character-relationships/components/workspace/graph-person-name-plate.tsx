"use client";

import { Crown } from "lucide-react";

import { TruncatedText } from "@/components/truncated-text";
import { cn } from "@/lib/utils";

const NAME_PLATE = {
  base: "flex items-center gap-1",
  dimmed: "text-muted-foreground",
  variant: {
    default: "max-w-32 rounded-xl border border-border bg-card/95 px-2 py-0.5 text-xs font-medium",
    root: "max-w-44 rounded-xl border border-primary/40 bg-card px-3 py-1 text-sm font-semibold text-ink shadow-soft",
  },
} as const;

export function GraphPersonNamePlate({
  isDimmed = false,
  isRoot,
  lines,
  name,
}: {
  isDimmed?: boolean;
  isRoot: boolean;
  lines: 1 | 2;
  name: string;
}) {
  const variant = isRoot ? NAME_PLATE.variant.root : NAME_PLATE.variant.default;

  return (
    <span className={cn(NAME_PLATE.base, variant, isDimmed && NAME_PLATE.dimmed)}>
      {isRoot ? <Crown aria-hidden className="size-3.5 shrink-0 text-primary" /> : null}
      <TruncatedText lines={lines} text={name} />
    </span>
  );
}
