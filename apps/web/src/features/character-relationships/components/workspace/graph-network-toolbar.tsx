"use client";

import type { Nullable } from "@app/shared";
import type { LucideIcon } from "lucide-react";

import { LayoutGrid, Route } from "lucide-react";
import { useTranslations } from "next-intl";

import { TooltipHint } from "@/components/tooltip-hint";
import { Button } from "@/components/ui/button";

import type { NetworkGrouping } from "../../model/workspace/graph-workspace-params";
import type { GraphNetworkAuxPanel, GraphNetworkPanels } from "./graph-network-panel";
import type { GraphNetworkSearchProps } from "./graph-network-search";
import type { GraphPersonFiltersPanelProps } from "./graph-person-filters-panel";

import { GRAPH_NETWORK_PANEL } from "./graph-network-panel";
import { GraphNetworkSearch } from "./graph-network-search";
import { GraphPersonFiltersPanel } from "./graph-person-filters-panel";

export type GraphToolbarNetwork = {
  effectiveGrouping: NetworkGrouping;
  panels: GraphNetworkPanels;
  resetKey: number;
  search: GraphNetworkSearchProps;
  triggerIds: Readonly<Record<GraphNetworkAuxPanel, string>>;
};

type GraphNetworkToolbarProps = {
  filters: Omit<GraphPersonFiltersPanelProps, "description" | "typesHint">;
  network: Nullable<GraphToolbarNetwork>;
  onOpenPath: () => void;
};

type PanelButtonProps = {
  icon: LucideIcon;
  label: string;
  labelClassName: string;
  name: string;
  network: GraphToolbarNetwork;
  panel: GraphNetworkAuxPanel;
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

  const viewLabel = t("networkControls.toolbar.view");
  const mode = t(`networkControls.view.options.${network.effectiveGrouping}.title`);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <GraphNetworkSearch {...network.search} key={network.resetKey} />
      <PanelButton
        icon={LayoutGrid}
        label={viewLabel}
        labelClassName="hidden @3xl/workspace:inline"
        name={t("networkControls.toolbar.viewCurrent", { label: viewLabel, mode })}
        network={network}
        panel="view"
      />
      <GraphPersonFiltersPanel
        {...filters}
        description={
          <>
            <span className="block">{t("networkControls.filters.lead")}</span>
            <span className="block">{t("networkControls.filters.empty")}</span>
          </>
        }
        onOpenChange={(open) => {
          if (open) network.panels.onClose();
        }}
        typesHint={t("networkControls.filters.typesHint")}
      />
      <PathButton label={pathLabel} onOpenPath={onOpenPath} />
    </div>
  );
}

function PanelButton({
  icon: Icon,
  label,
  labelClassName,
  name,
  network,
  panel,
}: PanelButtonProps) {
  const { panels } = network;
  const isOpen = panels.active === panel;

  return (
    <TooltipHint label={name}>
      <Button
        aria-controls={isOpen ? GRAPH_NETWORK_PANEL.id : undefined}
        aria-expanded={isOpen}
        aria-label={name}
        className="h-10"
        id={network.triggerIds[panel]}
        onClick={() => {
          if (isOpen) {
            panels.onClose();
            return;
          }
          panels.onOpen(panel);
        }}
        type="button"
        variant={isOpen ? "secondary" : "outline"}
      >
        <Icon aria-hidden className="size-4" />
        <span className={labelClassName}>{label}</span>
      </Button>
    </TooltipHint>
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
