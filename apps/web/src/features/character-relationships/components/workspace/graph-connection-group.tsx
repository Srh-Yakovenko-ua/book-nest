"use client";

import type { ReactNode } from "react";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

import type { GraphNeighborGroupId } from "../../model/workspace/graph-neighbor-group-config";

import { GRAPH_NEIGHBOR_GROUPS } from "../../model/workspace/graph-neighbor-group-config";
import { GRAPH_PERSON_TONES } from "./graph-person-tones";

type GraphConnectionGroupProps = {
  children: ReactNode;
  count: number;
  groupId: GraphNeighborGroupId;
  isOpen: boolean;
  label: string;
  onOpenChange: (isOpen: boolean) => void;
};

export function GraphConnectionGroup({
  children,
  count,
  groupId,
  isOpen,
  label,
  onOpenChange,
}: GraphConnectionGroupProps) {
  const t = useTranslations("relationships.workspace.neighborGroups");
  const { icon: Icon, tone } = GRAPH_NEIGHBOR_GROUPS.look[groupId];
  const Chevron = isOpen ? ChevronUp : ChevronDown;

  return (
    <Collapsible
      className="overflow-hidden rounded-xl border border-border bg-card"
      onOpenChange={onOpenChange}
      open={isOpen}
    >
      <h4 className="flex font-sans">
        <CollapsibleTrigger
          aria-label={[label, t("characterCount", { count })].join(", ")}
          className="flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 py-2 text-left font-sans tracking-normal transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset data-[state=closed]:bg-card data-[state=closed]:hover:bg-muted/60 data-[state=open]:bg-muted motion-reduce:transition-none"
          data-neighbor-trigger={groupId}
        >
          <Icon
            aria-hidden
            className={cn("size-4.5 shrink-0", GRAPH_PERSON_TONES[tone].iconColor)}
          />
          <span className="min-w-0 flex-1 text-sm font-semibold break-words text-ink">{label}</span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{count}</span>
          <Chevron aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </CollapsibleTrigger>
      </h4>
      <CollapsibleContent className="border-t border-border">
        <ul aria-label={label} className="flex flex-col divide-y divide-border">
          {children}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
