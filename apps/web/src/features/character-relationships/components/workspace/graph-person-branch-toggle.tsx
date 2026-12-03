"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const BRANCH_TOGGLE = {
  button:
    "nodrag nopan absolute -right-1 bottom-0 z-10 flex h-7 min-w-7 cursor-pointer items-center justify-center rounded-full border shadow-card outline-none after:absolute after:-inset-2.5 after:rounded-full focus-visible:ring-2 focus-visible:ring-ring",
  collapsed:
    "border-primary bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums hover:bg-primary/90",
  expanded:
    "pointer-events-none border-muted-foreground bg-card text-foreground opacity-0 transition-opacity duration-150 group-focus-within/person-node:pointer-events-auto group-focus-within/person-node:opacity-100 group-hover/person-node:pointer-events-auto group-hover/person-node:opacity-100 hover:bg-accent focus-visible:pointer-events-auto focus-visible:opacity-100 motion-reduce:transition-none",
  iconSize: 14,
  revealed: "pointer-events-auto opacity-100",
  tooltipSide: "right",
} as const;

type GraphPersonBranchToggleProps = {
  count: number;
  expanded: boolean;
  focusFallback: RefObject<Nullable<HTMLElement>>;
  name: string;
  onToggle: () => void;
  revealed: boolean;
};

export function GraphPersonBranchToggle({
  count,
  expanded,
  focusFallback,
  name,
  onToggle,
  revealed,
}: GraphPersonBranchToggleProps) {
  const t = useTranslations("relationships.workspace.node");
  const button = useRef<HTMLButtonElement>(null);
  const hasCount = !expanded && count > 0;

  useLayoutEffect(() => {
    const element = button.current;
    const fallback = focusFallback.current;
    return () => {
      if (element === null || element !== element.ownerDocument.activeElement) return;
      fallback?.focus();
    };
  }, [focusFallback]);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          aria-label={t(expanded ? "collapse" : "expand", { count, name })}
          className={cn(
            BRANCH_TOGGLE.button,
            expanded ? BRANCH_TOGGLE.expanded : BRANCH_TOGGLE.collapsed,
            expanded && revealed && BRANCH_TOGGLE.revealed,
          )}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
          ref={button}
          type="button"
        >
          {hasCount ? (
            <span aria-hidden>{t("badge", { count })}</span>
          ) : (
            <UiIcon name={expanded ? "minus" : "plus"} size={BRANCH_TOGGLE.iconSize} />
          )}
        </button>
      </TooltipTrigger>
      <TooltipContent side={BRANCH_TOGGLE.tooltipSide}>
        {t(expanded ? "collapseHint" : "expandHint", { count })}
      </TooltipContent>
    </Tooltip>
  );
}
