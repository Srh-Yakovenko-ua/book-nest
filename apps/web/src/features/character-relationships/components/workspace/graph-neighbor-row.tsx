"use client";

import type { Nullable } from "@app/shared";
import type { LucideIcon } from "lucide-react";

import { ChevronRight } from "lucide-react";

import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

import type { GraphNeighborFocusKey } from "../../model/workspace/graph-panel-list-memory";
import type { GraphNeighborChip } from "./use-graph-neighbor-label";

import { GraphPersonToneChip } from "./graph-person-relation-chip";

export type GraphNeighborRowMeta = {
  icon: LucideIcon;
  text: string;
};

export type GraphNeighborRowView = {
  avatarUrl: Nullable<string>;
  chips: readonly GraphNeighborChip[];
  disambiguation: Nullable<string>;
  isSelected: boolean;
  label: string;
  meta: Nullable<GraphNeighborRowMeta>;
  name: string;
  onHoverChange?: (isActive: boolean) => void;
  onSelect: () => void;
  searchNames: readonly string[];
};

const NEIGHBOR_ROW_STYLES = {
  base: "relative flex min-h-11 w-full cursor-pointer items-center gap-2 px-3 py-2 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset motion-reduce:transition-none",
  idle: "bg-card hover:bg-muted",
  selected:
    "bg-accent/30 before:absolute before:inset-y-1 before:left-0 before:w-1 before:rounded-full before:bg-primary",
} as const;

export function GraphNeighborRow({
  focusKey,
  view,
}: {
  focusKey?: GraphNeighborFocusKey;
  view: GraphNeighborRowView;
}) {
  const hints = [...new Set(view.chips.flatMap((chip) => (chip.hint === null ? [] : [chip.hint])))];
  const { onHoverChange } = view;

  return (
    <button
      aria-current={view.isSelected ? "true" : undefined}
      aria-label={view.meta === null ? view.label : `${view.label}, ${view.meta.text}`}
      className={cn(
        NEIGHBOR_ROW_STYLES.base,
        view.isSelected ? NEIGHBOR_ROW_STYLES.selected : NEIGHBOR_ROW_STYLES.idle,
      )}
      data-neighbor-group={focusKey?.groupId}
      data-neighbor-row={focusKey?.rowKey}
      onBlur={() => onHoverChange?.(false)}
      onClick={view.onSelect}
      onFocus={(event) => {
        if (onHoverChange === undefined || !event.currentTarget.matches(":focus-visible")) return;
        onHoverChange(true);
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") onHoverChange?.(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") onHoverChange?.(false);
      }}
      type="button"
    >
      <Avatar>
        {view.avatarUrl === null ? null : <AvatarImage alt="" src={view.avatarUrl} />}
        <AvatarFallback>{view.name.trim().charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 flex-col">
          <TruncatedText
            className="text-sm font-medium break-words text-foreground"
            lines={2}
            text={view.name}
          />
          {view.disambiguation === null ? null : (
            <span className="text-xs break-words text-muted-foreground">{view.disambiguation}</span>
          )}
        </span>
        {view.chips.length === 0 ? null : (
          <span className="flex min-w-0 flex-wrap gap-1">
            {view.chips.map((chip) => (
              <GraphPersonToneChip key={chip.key} label={chip.label} tone={chip.tone} />
            ))}
          </span>
        )}
        {hints.map((hint) => (
          <span className="text-xs break-words text-muted-foreground" key={hint}>
            {hint}
          </span>
        ))}
        {view.meta === null ? null : <NeighborRowMeta meta={view.meta} />}
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

function NeighborRowMeta({ meta: { icon: Icon, text } }: { meta: GraphNeighborRowMeta }) {
  return (
    <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0 break-words">{text}</span>
    </span>
  );
}
