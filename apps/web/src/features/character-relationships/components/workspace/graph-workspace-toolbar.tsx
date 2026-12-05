"use client";

import type { Nullable } from "@app/shared";

import { Route } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { TreeOptions } from "../../model/workspace/graph-tree-scene";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphGenealogyBarProps } from "./graph-genealogy-bar";
import type { GraphToolbarNetwork } from "./graph-network-toolbar";
import type { GraphPersonMapSearchSource } from "./graph-person-map-search";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { GraphGenealogyBar } from "./graph-genealogy-bar";
import { GraphNetworkToolbar } from "./graph-network-toolbar";
import { GraphPersonToolbar } from "./graph-person-toolbar";
import { GraphToolbarMoreActions } from "./graph-toolbar-more-actions";
import { GraphTreeFiltersPanel } from "./graph-tree-filters-panel";
import { GraphTreeToolbar } from "./graph-tree-toolbar";
import { useIsShortViewport } from "./use-is-short-viewport";

export type GraphToolbarGenealogy = Omit<GraphGenealogyBarProps, "compact" | "linkTypes" | "more">;

export type GraphToolbarMapSearch = GraphPersonMapSearchSource;

type GraphWorkspaceToolbarProps = {
  actions: GraphWorkspaceState["actions"];
  bookId: string;
  filtersTriggerId: string;
  genealogy: Nullable<GraphToolbarGenealogy>;
  immersive: boolean;
  mapSearch: Nullable<GraphToolbarMapSearch>;
  network: Nullable<GraphToolbarNetwork>;
  onTreeOptionsChange: (options: TreeOptions) => void;
  params: GraphWorkspaceParams;
  rootParticipant: Nullable<RelationshipParticipant>;
  treeOptions: TreeOptions;
  widthClass: WorkspaceWidthClass;
};

export function GraphWorkspaceToolbar({
  actions,
  bookId,
  filtersTriggerId,
  genealogy,
  immersive,
  mapSearch,
  network,
  onTreeOptionsChange,
  params,
  rootParticipant,
  treeOptions,
  widthClass,
}: GraphWorkspaceToolbarProps) {
  const t = useTranslations("relationships.workspace");
  const tBar = useTranslations("relationships.workspace.genealogy.bar");
  const isShort = useIsShortViewport();
  const isTree = params.view === "tree";
  const isGenealogy = isTree && params.treeScope === "full";
  const usesRoot = params.view !== "network" && !isGenealogy;
  const isGuidedStart = usesRoot && params.characterId === null;
  const isPersonScene = params.view === "person" && !isGuidedStart;
  const isBranchScene = isTree && !isGenealogy && !isGuidedStart;
  const grouped = isTree && (isShort || widthClass === "compact");
  const pathFrom = params.view === "network" ? null : params.characterId;

  if (params.view === "network") {
    return (
      <GraphNetworkToolbar
        filters={{
          onChange: actions.setNetworkFilters,
          onReset: actions.resetNetworkFilters,
          triggerId: filtersTriggerId,
          values: {
            categories: params.categories,
            networkGroups: params.networkGroups,
            networkRoles: params.networkRoles,
            types: params.types,
          },
        }}
        network={network}
        onOpenPath={() => actions.openPath({ from: null, origin: "toolbar" })}
      />
    );
  }

  if (isPersonScene) {
    return (
      <GraphPersonToolbar
        actions={actions}
        bookId={bookId}
        compact={widthClass === "compact"}
        filtersTriggerId={filtersTriggerId}
        mapSearch={mapSearch}
        params={params}
        rootParticipant={rootParticipant}
      />
    );
  }

  if (isBranchScene) {
    return (
      <GraphTreeToolbar
        actions={actions}
        bookId={bookId}
        compact={widthClass === "compact"}
        filtersTriggerId={filtersTriggerId}
        immersive={immersive}
        onTreeOptionsChange={onTreeOptionsChange}
        params={params}
        rootParticipant={rootParticipant}
        treeOptions={treeOptions}
        treeSearch={mapSearch}
      />
    );
  }

  if (isGenealogy) {
    const linkTypes = (
      <GraphTreeFiltersPanel
        labels={{
          counted: (count) => tBar("linkTypesCount", { count }),
          plain: tBar("linkTypes"),
          title: tBar("linkTypes"),
        }}
        onChange={onTreeOptionsChange}
        options={treeOptions}
        triggerId={filtersTriggerId}
      />
    );
    const more = (
      <GraphToolbarMoreActions
        onOpenPath={() => actions.openPath({ from: pathFrom })}
        triggerClassName="size-10"
      />
    );
    return (
      <div className="flex flex-wrap items-center gap-2">
        {genealogy === null ? (
          <>
            {linkTypes}
            {more}
          </>
        ) : (
          <GraphGenealogyBar
            {...genealogy}
            compact={widthClass === "compact"}
            linkTypes={linkTypes}
            more={more}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {grouped ? (
        <GraphToolbarMoreActions
          onOpenPath={() => actions.openPath({ from: pathFrom })}
          triggerClassName="size-10"
        />
      ) : (
        <Button
          className="h-10"
          data-graph-path-origin="toolbar"
          onClick={() => actions.openPath({ from: pathFrom, origin: "toolbar" })}
          type="button"
          variant="secondary"
        >
          <Route aria-hidden className="size-4" />
          {t("pathEntry")}
        </Button>
      )}
    </div>
  );
}
