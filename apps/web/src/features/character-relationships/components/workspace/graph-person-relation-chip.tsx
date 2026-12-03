"use client";

import { cn } from "@/lib/utils";

import type {
  GraphPairSemantics,
  GraphPairTone,
} from "../../model/workspace/graph-person-semantics";

import { GRAPH_PERSON_TONES } from "./graph-person-tones";
import { useGraphPairLabel } from "./use-graph-pair-label";

const RELATION_CHIP_STYLES = {
  base: "relative isolate inline-flex max-w-full min-w-0 items-center gap-1 rounded-full font-medium text-foreground",
  size: {
    canvas: "bg-card px-2 py-0.5 text-xs shadow-soft",
    default: "px-2 py-0.5 text-xs",
  },
} as const;

type GraphPersonRelationChipProps = {
  className?: string;
  label?: string;
  semantics: GraphPairSemantics;
  size?: GraphPersonRelationChipSize;
};

type GraphPersonRelationChipSize = keyof typeof RELATION_CHIP_STYLES.size;

type GraphPersonToneChipProps = {
  className?: string;
  label: string;
  size?: GraphPersonRelationChipSize;
  tone: GraphPairTone;
};

export function GraphPersonRelationChip({
  className,
  label,
  semantics,
  size = "default",
}: GraphPersonRelationChipProps) {
  const toLabel = useGraphPairLabel();

  return (
    <GraphPersonToneChip
      className={className}
      label={label ?? toLabel(semantics)}
      size={size}
      tone={semantics.tone}
    />
  );
}

export function GraphPersonToneChip({
  className,
  label,
  size = "default",
  tone,
}: GraphPersonToneChipProps) {
  const style = GRAPH_PERSON_TONES[tone];
  const Icon = style.icon;

  return (
    <span className={cn(RELATION_CHIP_STYLES.base, RELATION_CHIP_STYLES.size[size], className)}>
      <span aria-hidden className={cn("absolute inset-0 -z-10 rounded-full border", style.chip)} />
      <Icon aria-hidden className={cn("size-3.5 shrink-0", style.iconColor)} />
      <span className="min-w-0 truncate">{label}</span>
    </span>
  );
}
