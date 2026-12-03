"use client";

import type { BookDetailsView, CharacterGraphViewport, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { cn } from "@/lib/utils";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { NetworkBucket } from "../../model/workspace/graph-network-index";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type {
  GraphNetworkPresentation,
  GraphWorkspacePresentation,
} from "../../model/workspace/graph-workspace-presentation";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type { GraphWorkspaceLayoutRestore } from "../../model/workspace/graph-workspace-signature";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphNetworkNotice, GraphNetworkNoticeKind } from "./graph-network-notices";
import type { GraphNetworkPanels } from "./graph-network-panel";
import type {
  GraphNetworkGroupTab,
  GraphSceneSelection,
  GraphSceneValue,
} from "./graph-scene-context";
import type { GraphGenealogyFocusRequest } from "./graph-tree-scene-context";
import type { GraphWorkspaceCanvasLayout } from "./graph-workspace-canvas-controls";
import type { GraphPersonControlsPosition } from "./use-graph-person-camera";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { countGraphWorkspaceFilters } from "../../model/workspace/graph-workspace-params";
import { withRestoredPositions } from "../../model/workspace/graph-workspace-signature";
import { GraphConnectionsList } from "./graph-connections-list";
import { GraphNetworkEmptyState } from "./graph-network-empty-state";
import { GraphNetworkFocusBar } from "./graph-network-focus-bar";
import { GraphNetworkLegend } from "./graph-network-legend";
import { GraphNetworkNotices } from "./graph-network-notices";
import { GraphNetworkOverviewBudget } from "./graph-network-overview-budget";
import { GraphNetworkPanel, toNetworkPanelView } from "./graph-network-panel";
import { toGraphNetworkPanelTarget } from "./graph-network-panel-target";
import { toNetworkEmphasis, toNetworkSelectionIds } from "./graph-network-selection";
import { GraphWorkspaceCanvasLazy } from "./graph-workspace-canvas-lazy";
import { useCanvasFitHeight } from "./use-canvas-fit-height";
import { GRAPH_PERSON_CONTROLS_COVER } from "./use-graph-person-camera";
import { useNetworkBucketLabel } from "./use-network-bucket-label";

const NETWORK_SCENE = {
  budgetCover: { compact: 80, regular: 64 },
  canvas: {
    compact: "graph-person-canvas-compact",
    immersive: "graph-person-canvas-immersive",
    regular: "graph-person-canvas",
  },
  overlayCover: 392,
} as const;

export type GraphNetworkNavigation = {
  focusRequest: Nullable<GraphGenealogyFocusRequest>;
  notices: readonly GraphNetworkNotice[];
  onCameraChange: (viewport: CharacterGraphViewport) => void;
  onDismissNotice: (kind: GraphNetworkNoticeKind) => void;
  onExplore: (target: { aggregateId: string; bucketId: string }) => void;
  onFocusGroup: (bucketId: Nullable<string>) => void;
  onGroupTab: (tab: GraphNetworkGroupTab) => void;
  onMoreClusters: () => void;
  onMoreMembers: () => void;
  onOpenGroup: (bucketId: string) => void;
  onOpenMembers: () => void;
  onPickCharacter: (characterId: string) => void;
  onRequestFocus: (ids: readonly string[]) => void;
  onResetBlocked: () => void;
  onResetFilters: () => void;
  onResetMap: Nullable<() => void>;
  panels: GraphNetworkPanels;
  viewport: Nullable<CharacterGraphViewport>;
};

type GraphNetworkSceneProps = {
  actions: GraphWorkspaceState["actions"];
  book: BookDetailsView;
  bookId: string;
  immersive: boolean;
  layout: GraphWorkspaceCanvasLayout;
  layoutKey: string;
  network: GraphNetworkPresentation;
  networkNav: GraphNetworkNavigation;
  onClearSelection: () => void;
  onConfirmOverwrite: () => void;
  onDismissOverwrite: () => void;
  onRestoreFocus: () => void;
  onToggleImmersive: () => void;
  params: GraphWorkspaceParams;
  pendingOverwrite: boolean;
  placementKey: string;
  presentation: GraphWorkspacePresentation;
  reader: GraphReaderKey;
  relationshipActions: RelationshipActions;
  restore: Nullable<GraphWorkspaceLayoutRestore>;
  sceneKey: string;
  sceneValue: GraphSceneValue;
  selection: GraphSceneSelection;
  widthClass: WorkspaceWidthClass;
};

export function GraphNetworkScene({
  actions,
  book,
  bookId,
  immersive,
  layout,
  layoutKey,
  network,
  networkNav,
  onClearSelection,
  onConfirmOverwrite,
  onDismissOverwrite,
  onRestoreFocus,
  onToggleImmersive,
  params,
  pendingOverwrite,
  placementKey,
  presentation,
  reader,
  relationshipActions,
  restore,
  sceneKey,
  sceneValue,
  selection,
  widthClass,
}: GraphNetworkSceneProps) {
  const tStates = useTranslations("relationships.workspace.network.states");
  const toBucketLabel = useNetworkBucketLabel();
  const [isMiniMapOpen, setMiniMapOpen] = useState(true);
  const { index, scene } = network;
  const labelOf = (bucket: NetworkBucket) => toBucketLabel(bucket.label);
  const aggregates = new Map(scene.links.map((link) => [link.id, link] as const));
  const linkById = new Map([
    ...index.bucketLinks.map((link) => [link.id, link] as const),
    ...aggregates,
  ]);
  const target = toGraphNetworkPanelTarget({ index, labelOf, linkById, selection });
  const view = toNetworkPanelView({ aux: networkNav.panels.active, target });
  const isCompact = widthClass === "compact";
  const hasCanvas = presentation.empty === null;
  const fitRef = useCanvasFitHeight(hasCanvas && (immersive || !isCompact));
  const controlsPosition = toControlsPosition({ hasPanel: view !== null, widthClass });
  const isOverlayOpen = widthClass === "medium" && view !== null;
  const isInlinePanelOpen = !isCompact && view !== null;
  const focusIds = toNetworkSelectionIds({ aggregates, sceneValue, selection });
  const controlsCover = GRAPH_PERSON_CONTROLS_COVER[controlsPosition];

  const panel = (
    <GraphNetworkPanel
      bookId={bookId}
      focusBucketId={scene.kind === "focus" ? scene.bucket.id : null}
      hasSelection={selection !== null}
      index={index}
      isCharacterOnMap={(characterId) => sceneValue.characters.has(characterId)}
      isConnectionOnMap={(connectionId) => sceneValue.connections.has(connectionId)}
      labelOf={labelOf}
      onClose={onClearSelection}
      onExplore={networkNav.onExplore}
      onExploreAround={actions.makeCenter}
      onFindPath={(characterId) => actions.openPath({ from: characterId, origin: "details" })}
      onFocusOnMap={(characterId) => networkNav.onRequestFocus([characterId])}
      onGroupTab={networkNav.onGroupTab}
      onOpenAggregate={sceneValue.onAggregateOpen}
      onOpenCharacter={sceneValue.onCharacterOpen}
      onOpenConnection={sceneValue.onConnectionOpen}
      onOpenGroup={networkNav.onOpenGroup}
      onOpenGroupMap={(bucketId) => {
        if (isCompact) onClearSelection();
        networkNav.onFocusGroup(bucketId);
      }}
      onOpenTree={actions.openTree}
      onPickCharacter={networkNav.onPickCharacter}
      onRestoreFocus={onRestoreFocus}
      panels={networkNav.panels}
      reader={reader}
      relationshipActions={relationshipActions}
      view={view}
      visibleConnectionIds={
        new Set([
          ...scene.links.flatMap((link) => link.connectionIds),
          ...presentation.connections.map((connection) => connection.id),
        ])
      }
      widthClass={widthClass}
    />
  );

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      <GraphNetworkNotices
        bookId={bookId}
        hasActiveFilters={countGraphWorkspaceFilters(params) > 0}
        notices={networkNav.notices}
        onConfirmOverwrite={onConfirmOverwrite}
        onDismiss={networkNav.onDismissNotice}
        onDismissOverwrite={onDismissOverwrite}
        onOpenMapView={() => networkNav.panels.onOpen("view")}
        onResetBlocked={networkNav.onResetBlocked}
        onResetFilters={networkNav.onResetFilters}
        pendingOverwrite={pendingOverwrite}
        presentation={presentation}
      />
      <p className="sr-only" role="status">
        {presentation.empty === "filteredEmpty"
          ? `${tStates("filtered.title")} ${tStates("filtered.description")}`
          : null}
      </p>
      {presentation.empty === null ? null : (
        <div
          className={cn(
            "flex gap-3",
            isInlinePanelOpen
              ? NETWORK_SCENE.canvas[toCanvasSize({ immersive, isCompact })]
              : "flex-1",
          )}
        >
          <div className="relative flex min-w-0 flex-1 flex-col">
            <GraphNetworkEmptyState
              book={book}
              empty={presentation.empty}
              onResetFilters={networkNav.onResetFilters}
            />
            {widthClass === "medium" ? panel : null}
          </div>
          {isCompact ? panel : null}
          {widthClass === "wide" && view !== null ? (
            <div className="relative w-90 shrink-0">{panel}</div>
          ) : null}
        </div>
      )}
      {hasCanvas ? (
        <>
          {scene.kind === "focus" ? (
            <GraphNetworkFocusBar
              onFocusGroup={networkNav.onFocusGroup}
              onMoreMembers={networkNav.onMoreMembers}
              onOpenMembers={networkNav.onOpenMembers}
              scene={scene}
            />
          ) : null}
          <div className="flex gap-3">
            <div
              className={cn(
                "relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-soft",
                NETWORK_SCENE.canvas[toCanvasSize({ immersive, isCompact })],
              )}
              ref={fitRef}
            >
              <div className="relative min-h-0 flex-1 bg-radial from-card from-35% to-secondary/70">
                {scene.kind === "overview" ? (
                  <GraphNetworkOverviewBudget
                    controlsPosition={controlsPosition}
                    onMoreClusters={networkNav.onMoreClusters}
                    scene={scene}
                  />
                ) : null}
                <GraphWorkspaceCanvasLazy
                  aggregates={presentation.aggregates}
                  connections={presentation.connections}
                  controls={{
                    immersive,
                    layout,
                    onToggleImmersive,
                    position: controlsPosition,
                    rootId: null,
                  }}
                  layoutKey={layoutKey}
                  network={{
                    aggregates,
                    cover: {
                      ...controlsCover,
                      right: isOverlayOpen ? NETWORK_SCENE.overlayCover : controlsCover.right,
                      top:
                        scene.kind === "overview"
                          ? NETWORK_SCENE.budgetCover[isCompact ? "compact" : "regular"]
                          : controlsCover.top,
                    },
                    emphasis: toNetworkEmphasis({ aggregates, presentation, scene, selection }),
                    focusRequest: networkNav.focusRequest,
                    index,
                    miniMap:
                      isCompact || isOverlayOpen
                        ? null
                        : {
                            isOpen: isMiniMapOpen,
                            onToggle: () => setMiniMapOpen((current) => !current),
                          },
                    onCameraChange: networkNav.onCameraChange,
                    onFocusSelected:
                      focusIds.length === 0 ? null : () => networkNav.onRequestFocus(focusIds),
                    onResetMap: networkNav.onResetMap,
                  }}
                  onPaneClick={onClearSelection}
                  person={null}
                  placementKey={placementKey}
                  positions={withRestoredPositions({ positions: presentation.positions, restore })}
                  sceneKey={sceneKey}
                  value={sceneValue}
                  viewport={networkNav.viewport ?? restore?.viewport ?? null}
                />
                {widthClass === "medium" ? panel : null}
              </div>
              <GraphNetworkLegend
                hasSelection={selection !== null}
                scene={
                  scene.kind === "overview"
                    ? { hasLinks: scene.links.length > 0, kind: "overview" }
                    : { hasNeighbors: scene.neighbors.length > 0, kind: "focus" }
                }
              />
            </div>
            {isCompact ? panel : null}
            {widthClass === "wide" && view !== null ? (
              <div className="relative w-90 shrink-0">{panel}</div>
            ) : null}
          </div>
          <GraphConnectionsList
            aggregates={presentation.aggregates}
            characters={presentation.characters}
            clusters={presentation.clusters}
            connections={presentation.connections}
            onAggregateOpen={sceneValue.onAggregateOpen}
            onConnectionOpen={sceneValue.onConnectionOpen}
          />
        </>
      ) : null}
    </section>
  );
}

function toCanvasSize({
  immersive,
  isCompact,
}: {
  immersive: boolean;
  isCompact: boolean;
}): keyof typeof NETWORK_SCENE.canvas {
  if (isCompact) return "compact";
  return immersive ? "immersive" : "regular";
}

function toControlsPosition({
  hasPanel,
  widthClass,
}: {
  hasPanel: boolean;
  widthClass: WorkspaceWidthClass;
}): GraphPersonControlsPosition {
  if (widthClass === "compact") return "bottom-center";
  return widthClass === "medium" && hasPanel ? "top-left" : "top-right";
}
