"use client";

import type { Nullable } from "@app/shared";

import { Route } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";

import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { TreeOptions } from "../../model/workspace/graph-tree-scene";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphGenealogyBarProps } from "./graph-genealogy-bar";
import type { GraphToolbarNetwork } from "./graph-network-toolbar";
import type { GraphPersonMapSearchSource } from "./graph-person-map-search";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { GRAPH_TREE_SCOPES } from "../../model/workspace/graph-workspace-params";
import { RelationshipParticipantPicker } from "../relationship-participant-picker";
import { GraphGenealogyBar } from "./graph-genealogy-bar";
import { GraphNetworkToolbar } from "./graph-network-toolbar";
import { GraphPersonToolbar } from "./graph-person-toolbar";
import { GraphToolbarMoreActions } from "./graph-toolbar-more-actions";
import { GraphTreeFiltersPanel } from "./graph-tree-filters-panel";
import { GraphTreeGenerationsControl } from "./graph-tree-generations-control";
import { useIsShortViewport } from "./use-is-short-viewport";

const TOOLBAR = {
  pickerId: "graph-workspace-root-picker",
} as const;

export type GraphToolbarGenealogy = Omit<GraphGenealogyBarProps, "compact" | "linkTypes" | "more">;

export type GraphToolbarMapSearch = GraphPersonMapSearchSource;

type GraphWorkspaceToolbarProps = {
  actions: GraphWorkspaceState["actions"];
  bookId: string;
  filtersTriggerId: string;
  genealogy: Nullable<GraphToolbarGenealogy>;
  mapSearch: Nullable<GraphToolbarMapSearch>;
  network: Nullable<GraphToolbarNetwork>;
  onTreeOptionsChange: (options: TreeOptions) => void;
  params: GraphWorkspaceParams;
  rootParticipant: Nullable<RelationshipParticipant>;
  treeOptions: TreeOptions;
  widthClass: WorkspaceWidthClass;
};

export function GraphTreeScopeSwitch({
  actions,
  params,
}: {
  actions: GraphWorkspaceState["actions"];
  params: GraphWorkspaceParams;
}) {
  const t = useTranslations("relationships.workspace.treeScope");

  return (
    <Segmented
      label={t("label")}
      onValueChange={(value) => {
        const treeScope = GRAPH_TREE_SCOPES.find((scope) => scope === value);
        if (treeScope !== undefined) {
          actions.setTreeScope({ characterId: params.characterId, treeScope });
        }
      }}
      options={GRAPH_TREE_SCOPES.map((scope) => ({ label: t(scope), value: scope }))}
      size="toolbar"
      value={params.treeScope}
    />
  );
}

export function GraphWorkspaceToolbar({
  actions,
  bookId,
  filtersTriggerId,
  genealogy,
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
  const grouped = isTree && (isShort || widthClass === "compact");
  const pathFrom = params.view === "network" ? null : params.characterId;

  if (params.view === "network") {
    return (
      <GraphNetworkToolbar
        filters={{
          categories: params.categories,
          onChange: actions.setFilters,
          onReset: actions.resetFilters,
          triggerId: filtersTriggerId,
          types: params.types,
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
      {usesRoot && !isGuidedStart ? (
        <div className="w-full min-w-0 sm:w-72">
          <label className="sr-only" htmlFor={TOOLBAR.pickerId}>
            {t("picker.label")}
          </label>
          <RelationshipParticipantPicker
            bookId={bookId}
            clear={{ label: t("picker.clear"), onClear: actions.clearCharacter }}
            excludedIds={[]}
            id={TOOLBAR.pickerId}
            invalid={false}
            onBlur={() => undefined}
            onChange={(participant) => actions.chooseCharacter(participant.id)}
            value={rootParticipant}
          />
        </div>
      ) : null}
      {isTree && !isGuidedStart ? (
        <>
          <GraphTreeGenerationsControl actions={actions} params={params} widthClass={widthClass} />
          <GraphTreeFiltersPanel
            onChange={onTreeOptionsChange}
            options={treeOptions}
            triggerId={filtersTriggerId}
          />
        </>
      ) : null}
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
