"use client";

import type { Nullable } from "@app/shared";

import { CHARACTER_GRAPH_DEPTH_MAX, CHARACTER_GRAPH_DEPTH_MIN } from "@app/shared";
import { Route, Search, UnfoldVertical } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";

import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { TreeOptions } from "../../model/workspace/graph-tree-scene";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphGenealogyBarProps } from "./graph-genealogy-bar";
import type { GraphToolbarNetwork } from "./graph-network-toolbar";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { GRAPH_TREE_SCOPES } from "../../model/workspace/graph-workspace-params";
import { RelationshipParticipantPicker } from "../relationship-participant-picker";
import { GraphGenealogyBar } from "./graph-genealogy-bar";
import { GraphNetworkToolbar } from "./graph-network-toolbar";
import { GraphPersonFiltersPanel } from "./graph-person-filters-panel";
import { GraphPersonLinesSwitch } from "./graph-person-lines-switch";
import { GraphPersonMapSearchDialog, GraphPersonMapSearchPopover } from "./graph-person-map-search";
import { GraphPersonModeSwitch } from "./graph-person-mode-switch";
import { GraphTreeFiltersPanel } from "./graph-tree-filters-panel";
import { GraphTreeGenerationsControl } from "./graph-tree-generations-control";
import { useIsShortViewport } from "./use-is-short-viewport";

const TOOLBAR = {
  depthOptions: Array.from(
    { length: CHARACTER_GRAPH_DEPTH_MAX - CHARACTER_GRAPH_DEPTH_MIN + 1 },
    (_, index) => CHARACTER_GRAPH_DEPTH_MIN + index,
  ),
  pickerId: "graph-workspace-root-picker",
} as const;

export type GraphToolbarGenealogy = Omit<GraphGenealogyBarProps, "compact"> & {
  collapsedBranches: number;
  hiddenCount: number;
  onExpandAll: () => void;
};

export type GraphToolbarMapSearch = {
  characters: GraphWorkspacePresentation["characters"];
  onSelect: (characterId: string) => void;
};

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
  const isShort = useIsShortViewport();
  const isTree = params.view === "tree";
  const isGenealogy = isTree && params.treeScope === "full";
  const usesRoot = params.view !== "network" && !isGenealogy;
  const isGuidedStart = usesRoot && params.characterId === null;
  const isPersonScene = params.view === "person" && !isGuidedStart;
  const isPersonCompact = isPersonScene && widthClass === "compact";
  const grouped = (isTree && (isShort || widthClass === "compact")) || isPersonCompact;
  const pathFrom = params.view === "network" ? null : params.characterId;
  const isPersonControls = isPersonScene && !isPersonCompact;
  const controlSize = isPersonCompact ? "touch" : "toolbar";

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

  return (
    <div className="flex flex-wrap items-center gap-2">
      {genealogy === null ? null : (
        <GraphGenealogyBar {...genealogy} compact={grouped && widthClass === "compact"} />
      )}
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
      {isPersonScene ? (
        <div className={cn("flex items-center gap-2", isPersonCompact && "flex-1")}>
          <span aria-hidden className="hidden text-sm text-muted-foreground @3xl/workspace:inline">
            {t("depth.label")}
          </span>
          <Segmented
            block={isPersonCompact}
            label={t("depth.label")}
            onValueChange={(value) => actions.setDepth(Number(value))}
            options={TOOLBAR.depthOptions.map((depth) => ({
              label: t("depth.short", { depth }),
              value: String(depth),
            }))}
            size={controlSize}
            value={String(params.depth)}
          />
        </div>
      ) : null}
      {isTree && !isGuidedStart ? (
        <>
          {isGenealogy ? null : (
            <GraphTreeGenerationsControl
              actions={actions}
              params={params}
              widthClass={widthClass}
            />
          )}
          <GraphTreeFiltersPanel
            onChange={onTreeOptionsChange}
            options={treeOptions}
            triggerId={filtersTriggerId}
          />
        </>
      ) : null}
      {isPersonScene ? (
        <GraphPersonFiltersPanel
          categories={params.categories}
          onChange={actions.setFilters}
          onReset={actions.resetFilters}
          triggerId={filtersTriggerId}
          triggerSize={isPersonCompact ? "touch" : "regular"}
          types={params.types}
        />
      ) : null}
      {grouped ? (
        <MoreActions
          genealogy={genealogy}
          mapSearch={isPersonCompact && params.personMode === "map" ? mapSearch : null}
          onOpenPath={() =>
            actions.openPath(
              isPersonCompact ? { from: pathFrom, origin: "toolbar" } : { from: pathFrom },
            )
          }
          triggerClassName={isPersonCompact ? "size-11" : "size-10"}
        />
      ) : (
        <>
          {genealogy === null ? null : <ExpandAllButton genealogy={genealogy} />}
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
        </>
      )}
      {isPersonControls && params.personMode === "map" ? (
        <GraphPersonLinesSwitch actions={actions} params={params} />
      ) : null}
      {isPersonControls && params.personMode === "map" && mapSearch !== null ? (
        <GraphPersonMapSearchPopover
          characters={mapSearch.characters}
          onSelect={mapSearch.onSelect}
        />
      ) : null}
      {isPersonControls ? (
        <div className="ml-auto">
          <GraphPersonModeSwitch actions={actions} block={false} params={params} size="toolbar" />
        </div>
      ) : null}
    </div>
  );
}

function ExpandAllButton({ genealogy }: { genealogy: GraphToolbarGenealogy }) {
  const t = useTranslations("relationships.workspace.genealogy.bar");
  const { collapsedBranches, hiddenCount, onExpandAll } = genealogy;
  const isInert = collapsedBranches === 0;

  return (
    <Button
      aria-disabled={isInert}
      aria-label={
        isInert
          ? t("expandAll")
          : t("expandAllLabel", { branches: collapsedBranches, hidden: hiddenCount })
      }
      className="h-10 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      onClick={() => {
        if (!isInert) onExpandAll();
      }}
      type="button"
      variant="outline"
    >
      <UnfoldVertical aria-hidden className="size-4" />
      {isInert ? t("expandAll") : t("expandAllCount", { count: collapsedBranches })}
    </Button>
  );
}

function MoreActions({
  genealogy,
  mapSearch,
  onOpenPath,
  triggerClassName,
}: {
  genealogy: Nullable<GraphToolbarGenealogy>;
  mapSearch: Nullable<GraphToolbarMapSearch>;
  onOpenPath: () => void;
  triggerClassName: "size-10" | "size-11";
}) {
  const t = useTranslations("relationships.workspace");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const isSearchRequested = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={t("toolbar.more")}
            className={triggerClassName}
            data-graph-path-origin="toolbar"
            ref={trigger}
            size="icon"
            type="button"
            variant="outline"
          >
            <UiIcon name="more" size={18} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-72"
          onCloseAutoFocus={(event) => {
            if (!isSearchRequested.current) return;
            isSearchRequested.current = false;
            event.preventDefault();
            setIsSearchOpen(true);
          }}
        >
          {genealogy === null ? null : (
            <DropdownMenuItem
              disabled={genealogy.collapsedBranches === 0}
              onSelect={genealogy.onExpandAll}
            >
              <UnfoldVertical aria-hidden />
              <span className="flex min-w-0 flex-col">
                <span>
                  {genealogy.collapsedBranches === 0
                    ? t("genealogy.bar.expandAll")
                    : t("genealogy.bar.expandAllCount", { count: genealogy.collapsedBranches })}
                </span>
                {genealogy.collapsedBranches === 0 ? null : (
                  <span className="text-xs text-muted-foreground">
                    {t("genealogy.bar.hiddenCharacters", { count: genealogy.hiddenCount })}
                  </span>
                )}
              </span>
            </DropdownMenuItem>
          )}
          {mapSearch === null ? null : (
            <DropdownMenuItem
              onSelect={() => {
                isSearchRequested.current = true;
              }}
            >
              <Search aria-hidden />
              {t("mapSearch.trigger")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={onOpenPath}>
            <Route aria-hidden />
            {t("pathEntry")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {mapSearch === null ? null : (
        <GraphPersonMapSearchDialog
          characters={mapSearch.characters}
          onOpenChange={setIsSearchOpen}
          onSelect={mapSearch.onSelect}
          open={isSearchOpen}
          returnFocus={trigger}
        />
      )}
    </>
  );
}
