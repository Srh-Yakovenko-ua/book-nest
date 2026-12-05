"use client";

import type { Nullable } from "@app/shared";

import { Route } from "lucide-react";
import { useTranslations } from "next-intl";

import { TooltipHint } from "@/components/tooltip-hint";
import { Button } from "@/components/ui/button";

import type { NetworkGroupFilterOption } from "../../model/workspace/graph-network-filters";
import type { GraphNetworkFiltersPanelProps } from "./graph-network-filters-panel";
import type { GraphNetworkPanels } from "./graph-network-panel";
import type { GraphNetworkSearchProps } from "./graph-network-search";

import { GraphNetworkFiltersPanel } from "./graph-network-filters-panel";
import { GraphNetworkSearch } from "./graph-network-search";

export type GraphToolbarNetwork = {
  filterGroups: readonly NetworkGroupFilterOption[];
  panels: GraphNetworkPanels;
  resetKey: number;
  search: GraphNetworkSearchProps;
};

type GraphNetworkToolbarProps = {
  filters: Omit<GraphNetworkFiltersPanelProps, "groups" | "onOpenChange">;
  network: Nullable<GraphToolbarNetwork>;
  onOpenPath: () => void;
};

export function GraphNetworkToolbar({ filters, network, onOpenPath }: GraphNetworkToolbarProps) {
  const t = useTranslations("relationships.workspace");
  const pathLabel = t("pathEntry");

  if (network === null) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <PathButton label={pathLabel} onOpenPath={onOpenPath} />
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <GraphNetworkSearch {...network.search} key={network.resetKey} />
      <GraphNetworkFiltersPanel
        {...filters}
        groups={network.filterGroups}
        onOpenChange={(open) => {
          if (open) network.panels.onClose();
        }}
      />
      <PathButton label={pathLabel} onOpenPath={onOpenPath} />
    </div>
  );
}

function PathButton({ label, onOpenPath }: { label: string; onOpenPath: () => void }) {
  return (
    <TooltipHint label={label}>
      <Button
        aria-label={label}
        className="h-10"
        data-graph-path-origin="toolbar"
        onClick={onOpenPath}
        type="button"
        variant="secondary"
      >
        <Route aria-hidden className="size-4" />
        <span className="hidden @3xl/workspace:inline">{label}</span>
      </Button>
    </TooltipHint>
  );
}
