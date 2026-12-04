"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useId } from "react";

import { cn } from "@/lib/utils";

export const TOOLBAR_ZONES = {
  clip: "-m-1 overflow-hidden p-1",
  controls: "flex flex-wrap items-center gap-2",
  frame: "rounded-xl border border-border bg-card p-3",
  grow: {
    compact: "",
    regular: "grow",
  },
  heading: "flex items-center gap-1.5 font-sans text-xs font-medium text-muted-foreground",
  headingIcon: "size-3.5 shrink-0 text-primary",
  rows: {
    compact: "flex flex-col gap-2",
    regular: "flex max-w-full min-w-0 flex-wrap gap-4",
  },
  section:
    "relative flex min-w-0 flex-col gap-2 before:absolute before:inset-y-0 before:-left-2 before:w-px before:bg-border",
} as const;

export function ToolbarSection({
  children,
  className,
  compact,
  icon: Icon,
  title,
}: {
  children: ReactNode;
  className?: string;
  compact: boolean;
  icon: LucideIcon;
  title: string;
}) {
  const headingId = useId();

  return (
    <div aria-labelledby={headingId} className={cn(TOOLBAR_ZONES.section, className)} role="group">
      <p className={compact ? "sr-only" : TOOLBAR_ZONES.heading} id={headingId}>
        <Icon aria-hidden className={TOOLBAR_ZONES.headingIcon} />
        {title}
      </p>
      <div className={TOOLBAR_ZONES.controls}>{children}</div>
    </div>
  );
}
