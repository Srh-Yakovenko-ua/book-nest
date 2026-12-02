"use client";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const BRANCH_TOGGLE = {
  button:
    "nodrag nopan absolute -right-1 bottom-0 z-10 flex size-7 cursor-pointer items-center justify-center rounded-full border border-muted-foreground bg-card text-foreground shadow-card outline-none after:absolute after:-inset-2.5 after:rounded-full hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
  iconSize: 14,
  tooltipSide: "right",
} as const;

type GraphPersonBranchToggleProps = {
  count: number;
  expanded: boolean;
  name: string;
  onToggle: () => void;
};

export function GraphPersonBranchToggle({
  count,
  expanded,
  name,
  onToggle,
}: GraphPersonBranchToggleProps) {
  const t = useTranslations("relationships.workspace.node");

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          aria-label={t(expanded ? "collapse" : "expand", { name })}
          className={BRANCH_TOGGLE.button}
          onClick={(event) => {
            event.stopPropagation();
            onToggle();
          }}
          type="button"
        >
          <UiIcon name={expanded ? "minus" : "plus"} size={BRANCH_TOGGLE.iconSize} />
        </button>
      </TooltipTrigger>
      <TooltipContent side={BRANCH_TOGGLE.tooltipSide}>
        {t(expanded ? "collapseHint" : "expandHint", { count })}
      </TooltipContent>
    </Tooltip>
  );
}
