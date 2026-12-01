"use client";

import type { Nullable } from "@app/shared";

import {
  CHARACTER_GRAPH_DEPTH_MAX,
  CHARACTER_GRAPH_DEPTH_MIN,
  FAMILY_TREE_GENERATIONS,
} from "@app/shared";
import { Route, UnfoldVertical, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Segmented } from "@/components/ui/segmented";

import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { TreeOptions } from "../../model/workspace/graph-tree-scene";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphGenealogyBarProps } from "./graph-genealogy-bar";
import type { GraphToolbarNetwork } from "./graph-network-toolbar";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { GRAPH_TREE_SCOPES } from "../../model/workspace/graph-workspace-params";
import { RelationshipParticipantPicker } from "../relationship-participant-picker";
import { GraphGenealogyBar } from "./graph-genealogy-bar";
import { GraphNetworkToolbar } from "./graph-network-toolbar";
import { GraphPersonFiltersPanel } from "./graph-person-filters-panel";
import { GraphPersonModeSwitch } from "./graph-person-mode-switch";
import { GraphTreeFiltersPanel } from "./graph-tree-filters-panel";
import { useIsShortViewport } from "./use-is-short-viewport";

const TOOLBAR = {
  depthOptions: Array.from(
    { length: CHARACTER_GRAPH_DEPTH_MAX - CHARACTER_GRAPH_DEPTH_MIN + 1 },
    (_, index) => CHARACTER_GRAPH_DEPTH_MIN + index,
  ),
  generationOptions: Array.from(
    { length: FAMILY_TREE_GENERATIONS.max - FAMILY_TREE_GENERATIONS.min + 1 },
    (_, index) => FAMILY_TREE_GENERATIONS.min + index,
  ),
  pickerId: "graph-workspace-root-picker",
} as const;

export type GraphToolbarGenealogy = Omit<GraphGenealogyBarProps, "compact"> & {
  collapsedBranches: number;
  hiddenCount: number;
  onExpandAll: () => void;
};

type GraphWorkspaceToolbarProps = {
  actions: GraphWorkspaceState["actions"];
  bookId: string;
  filtersTriggerId: string;
  genealogy: Nullable<GraphToolbarGenealogy>;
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
      {params.view === "person" && !isGuidedStart ? (
        <div className="flex items-center gap-2">
          <span aria-hidden className="hidden text-sm text-muted-foreground @3xl/workspace:inline">
            {t("depth.label")}
          </span>
          <Segmented
            label={t("depth.label")}
            onValueChange={(value) => actions.setDepth(Number(value))}
            options={TOOLBAR.depthOptions.map((depth) => ({
              label: t("depth.short", { depth }),
              value: String(depth),
            }))}
            size="toolbar"
            value={String(params.depth)}
          />
        </div>
      ) : null}
      {isTree && !isGuidedStart ? (
        <>
          {isGenealogy ? null : <GenerationsControl actions={actions} params={params} />}
          <GraphTreeFiltersPanel
            onChange={onTreeOptionsChange}
            options={treeOptions}
            triggerId={filtersTriggerId}
          />
        </>
      ) : null}
      {params.view === "person" && !isGuidedStart ? (
        <GraphPersonFiltersPanel
          categories={params.categories}
          onChange={actions.setFilters}
          onReset={actions.resetFilters}
          triggerId={filtersTriggerId}
          types={params.types}
        />
      ) : null}
      {grouped ? (
        <MoreActions
          genealogy={genealogy}
          onOpenPath={() => actions.openPath({ from: pathFrom })}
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
      {params.view === "person" && !isGuidedStart && widthClass !== "compact" ? (
        <div className="ml-auto">
          <GraphPersonModeSwitch actions={actions} block={false} params={params} />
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

function GenerationsControl({
  actions,
  params,
}: {
  actions: GraphWorkspaceState["actions"];
  params: GraphWorkspaceParams;
}) {
  const t = useTranslations("relationships.workspace.generations");
  const renderGroups = (segmentedClassName?: string) => (
    <>
      {(["treeUp", "treeDown"] as const).map((key) => (
        <div className="flex items-center justify-between gap-2" key={key}>
          <span aria-hidden className="text-sm text-muted-foreground">
            {t(key === "treeUp" ? "ancestors" : "descendants")}
          </span>
          <Segmented
            className={segmentedClassName}
            label={t(key === "treeUp" ? "ancestorsLabel" : "descendantsLabel")}
            onValueChange={(value) =>
              actions.setGenerations({
                treeDown: key === "treeDown" ? Number(value) : params.treeDown,
                treeUp: key === "treeUp" ? Number(value) : params.treeUp,
              })
            }
            options={TOOLBAR.generationOptions.map((count) => ({
              label: String(count),
              value: String(count),
            }))}
            value={String(params[key])}
          />
        </div>
      ))}
    </>
  );

  return (
    <>
      <div
        aria-label={t("label")}
        className="hidden h-10 items-center gap-3 rounded-full border border-border bg-card px-3 @7xl/workspace:flex"
        role="group"
      >
        <span className="flex items-center gap-1.5 text-sm font-medium">
          <UsersRound aria-hidden className="size-4 text-icon" />
          {t("label")}
        </span>
        {renderGroups("h-8 shrink-0 items-stretch [&_[data-slot=segmented-item]]:py-0")}
      </div>
      <Popover>
        <PopoverTrigger asChild>
          <Button className="h-10 @7xl/workspace:hidden" type="button" variant="outline">
            <UsersRound aria-hidden className="size-4" />
            {t("trigger", { down: params.treeDown, up: params.treeUp })}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" aria-label={t("label")} className="flex w-72 flex-col gap-3">
          {renderGroups()}
        </PopoverContent>
      </Popover>
    </>
  );
}

function MoreActions({
  genealogy,
  onOpenPath,
}: {
  genealogy: Nullable<GraphToolbarGenealogy>;
  onOpenPath: () => void;
}) {
  const t = useTranslations("relationships.workspace");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("toolbar.more")}
          className="size-10"
          size="icon"
          type="button"
          variant="outline"
        >
          <UiIcon name="more" size={18} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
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
        <DropdownMenuItem onSelect={onOpenPath}>
          <Route aria-hidden />
          {t("pathEntry")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
