"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";

import { cn } from "@/lib/utils";

const PICKED_VALUE = {
  icon: "flex size-7 shrink-0 items-center justify-center rounded-full",
  tone: {
    accent: "bg-primary/10 text-primary",
    neutral: "bg-muted text-muted-foreground",
  },
} as const;

type GraphToolbarPickTone = keyof typeof PICKED_VALUE.tone;

export function GraphToolbarPickedValue({
  caption,
  icon,
  name,
  nameSlot,
  textRef,
  tone,
}: {
  caption: string;
  icon: LucideIcon;
  name: string;
  nameSlot?: ReactNode;
  textRef?: Ref<HTMLSpanElement>;
  tone: GraphToolbarPickTone;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <GraphToolbarPickIcon icon={icon} tone={tone} />
      <span className="flex min-w-0 flex-col items-start text-start" ref={textRef}>
        <span className="max-w-full truncate text-xs leading-4 text-muted-foreground">
          {caption}
        </span>
        {nameSlot ?? (
          <span className="max-w-full truncate text-sm leading-5 text-foreground">{name}</span>
        )}
      </span>
    </span>
  );
}

export function GraphToolbarPickIcon({
  icon: Icon,
  tone,
}: {
  icon: LucideIcon;
  tone: GraphToolbarPickTone;
}) {
  return (
    <span aria-hidden className={cn(PICKED_VALUE.icon, PICKED_VALUE.tone[tone])}>
      <Icon className="size-4" />
    </span>
  );
}
