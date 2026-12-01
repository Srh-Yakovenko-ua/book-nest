"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { NetworkScene } from "../../model/workspace/graph-network-scene";
import type { GraphPersonControlsPosition } from "./use-graph-person-camera";

import { NETWORK_SCENE_BUDGET } from "../../model/workspace/graph-network-scene";

const OVERVIEW_BUDGET = {
  placement: {
    "bottom-center": "inset-x-3",
    "top-left": "right-3 left-20",
    "top-right": "right-20 left-3",
  },
} as const satisfies { placement: Record<GraphPersonControlsPosition, string> };

type GraphNetworkOverviewBudgetProps = {
  controlsPosition: GraphPersonControlsPosition;
  onMoreClusters: () => void;
  scene: Extract<NetworkScene, { kind: "overview" }>;
};

export function GraphNetworkOverviewBudget({
  controlsPosition,
  onMoreClusters,
  scene,
}: GraphNetworkOverviewBudgetProps) {
  const t = useTranslations("relationships.workspace.network.overview");
  const shown = scene.buckets.length;
  const remaining = scene.hiddenBucketCount;
  const showsAll = remaining <= NETWORK_SCENE_BUDGET.clusters;

  return (
    <div
      className={cn(
        "pointer-events-none absolute top-3 z-10 flex",
        OVERVIEW_BUDGET.placement[controlsPosition],
      )}
    >
      <div
        aria-label={t("label")}
        className="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-0.5 gap-y-0.5 rounded-2xl border border-border bg-card/95 py-0.5 pr-0.5 pl-2.5 text-xs whitespace-nowrap shadow-soft backdrop-blur-sm @lg/workspace:gap-x-1 @lg/workspace:py-1 @lg/workspace:pr-1 @lg/workspace:pl-3 @lg/workspace:text-sm"
        role="group"
      >
        <span className="py-1 pr-1 text-foreground @lg/workspace:pr-2">
          {t("shown", { shown, total: shown + remaining })}
        </span>
        {remaining === 0 ? null : (
          <Button
            className="text-primary hover:text-primary @lg/workspace:h-8 @lg/workspace:text-sm"
            onClick={onMoreClusters}
            size="xs"
            type="button"
            variant="ghost"
          >
            <Plus aria-hidden className="hidden @lg/workspace:block" />
            {showsAll
              ? t("showAll", { count: remaining })
              : t("showMore", { count: scene.nextBucketCount })}
          </Button>
        )}
      </div>
    </div>
  );
}
