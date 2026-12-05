"use client";

import type { BookDetailsView, CharacterGraphViewport, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { NetworkBucket, NetworkIndex } from "../../model/workspace/graph-network-index";
import type {
  GraphNetworkGroupTab,
  GraphNetworkPanelEntry,
} from "../../model/workspace/graph-network-panel-memory";
import type {
  NetworkFocusState,
  NetworkFocusUnconfirmedReason,
} from "../../model/workspace/graph-network-scope";
import type { GraphNetworkStatsScope } from "../../model/workspace/graph-network-stats";
import type { GraphPersonPaneSize } from "../../model/workspace/graph-person-camera";
import type { GraphWorkspacePositions } from "../../model/workspace/graph-workspace-layout";
import type {
  GraphNetworkPresentation,
  GraphPresentationEmpty,
  GraphWorkspacePresentation,
} from "../../model/workspace/graph-workspace-presentation";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type { GraphWorkspaceLayoutRestore } from "../../model/workspace/graph-workspace-signature";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphNetworkFocusHeading } from "./graph-network-focus-bar";
import type { GraphNetworkNotice, GraphNetworkNoticeKind } from "./graph-network-notices";
import type { GraphNetworkPanels } from "./graph-network-panel";
import type { NetworkHighlightTarget } from "./graph-network-selection";
import type { GraphSceneSelection, GraphSceneValue } from "./graph-scene-context";
import type { GraphGenealogyFocusRequest } from "./graph-tree-scene-context";
import type { GraphWorkspaceCanvasLayout } from "./graph-workspace-canvas-controls";
import type { GraphPersonControlsPosition, GraphPersonCover } from "./use-graph-person-camera";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { toNetworkBadgeSpotsOnce } from "../../model/workspace/graph-network-badges";
import { withRestoredPositions } from "../../model/workspace/graph-workspace-signature";
import {
  GraphNetworkEmptyState,
  GraphNetworkFocusUnconfirmedState,
} from "./graph-network-empty-state";
import { GraphNetworkFocusBar } from "./graph-network-focus-bar";
import { GraphNetworkLegend, toNetworkLegendItems } from "./graph-network-legend";
import { GraphNetworkNotices } from "./graph-network-notices";
import { fitsNetworkPane } from "./graph-network-pane-fit";
import { GraphNetworkPanel, toNetworkPanelView } from "./graph-network-panel";
import { toGraphNetworkPanelTarget } from "./graph-network-panel-target";
import {
  toNetworkEmphasis,
  toNetworkSelectedEdgeIds,
  toNetworkSelectionIds,
} from "./graph-network-selection";
import { GraphWorkspaceCanvasLazy } from "./graph-workspace-canvas-lazy";
import { useCanvasFitHeight } from "./use-canvas-fit-height";
import { GRAPH_PERSON_CONTROLS_COVER } from "./use-graph-person-camera";
import { useNetworkBucketLabel } from "./use-network-bucket-label";

const NETWORK_SCENE = {
  canvas: {
    compact: "graph-person-canvas-compact",
    immersive: "graph-person-canvas-immersive",
    regular: "graph-person-canvas",
  },
  miniMapResizeMargin: 0.15,
  overlayCover: 392,
} as const;

export type GraphNetworkNavigation = {
  focus: NetworkFocusState;
  focusRequest: Nullable<GraphGenealogyFocusRequest>;
  notices: readonly GraphNetworkNotice[];
  onCameraChange: (viewport: CharacterGraphViewport) => void;
  onDismissNotice: (kind: GraphNetworkNoticeKind) => void;
  onExplore: (target: { aggregateId: string; bucketId: string }) => void;
  onFocusGroup: (bucketId: Nullable<string>) => void;
  onGroupTab: (tab: GraphNetworkGroupTab) => void;
  onOpenEntry: (entry: GraphNetworkPanelEntry) => void;
  onOpenGroupMembers: (bucketId: string) => void;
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
  networkStatsScope: GraphNetworkStatsScope;
  onClearSelection: () => void;
  onConfirmOverwrite: () => void;
  onDismissOverwrite: () => void;
  onRestoreFocus: () => void;
  onToggleImmersive: () => void;
  pendingOverwrite: boolean;
  placementKey: string;
  presentation: GraphWorkspacePresentation;
  reader: GraphReaderKey;
  relationshipActions: RelationshipActions;
  restore: Nullable<GraphWorkspaceLayoutRestore>;
  sceneKey: string;
  sceneValue: GraphSceneValue;
  selection: GraphSceneSelection;
  statusId: string;
  widthClass: WorkspaceWidthClass;
};

type NetworkMiniMapAuto = {
  isOpen: boolean;
  layoutKey: string;
  narrowedPane: Nullable<GraphPersonPaneSize>;
  pane: Nullable<GraphPersonPaneSize>;
  sceneKey: string;
};

type NetworkMiniMapMode = "auto" | "hidden" | "shown";

type NetworkSceneBody =
  | { empty: GraphPresentationEmpty; kind: "empty" }
  | { kind: "canvas" }
  | { kind: "unconfirmed"; reason: NetworkFocusUnconfirmedReason };

type SceneHover = { sceneKey: string; target: NetworkHighlightTarget };

export function GraphNetworkScene({
  actions,
  book,
  bookId,
  immersive,
  layout,
  layoutKey,
  network,
  networkNav,
  networkStatsScope,
  onClearSelection,
  onConfirmOverwrite,
  onDismissOverwrite,
  onRestoreFocus,
  onToggleImmersive,
  pendingOverwrite,
  placementKey,
  presentation,
  reader,
  relationshipActions,
  restore,
  sceneKey,
  sceneValue,
  selection,
  statusId,
  widthClass,
}: GraphNetworkSceneProps) {
  const tStates = useTranslations("relationships.workspace.network.states");
  const toBucketLabel = useNetworkBucketLabel();
  const [miniMapMode, setMiniMapMode] = useState<NetworkMiniMapMode>("auto");
  const [miniMapAuto, setMiniMapAuto] = useState<Nullable<NetworkMiniMapAuto>>(null);
  const [paneSize, setPaneSize] = useState<Nullable<GraphPersonPaneSize>>(null);
  const [hovered, setHovered] = useState<Nullable<SceneHover>>(null);
  const hover = hovered?.sceneKey === sceneKey ? hovered.target : null;
  const { index, scene } = network;
  const labelOf = (bucket: NetworkBucket) => toBucketLabel(bucket.label);
  const aggregates = new Map(scene.links.map((link) => [link.id, link] as const));
  const linkById = new Map([
    ...aggregates,
    ...index.bucketLinks.map((link) => [link.id, link] as const),
  ]);
  const focusBucketId = scene.kind === "focus" ? scene.bucket.id : null;
  const toPanelTarget = (entry: GraphSceneSelection) =>
    toGraphNetworkPanelTarget({ focusBucketId, index, labelOf, linkById, selection: entry });
  const target = toPanelTarget(selection);
  const view = toNetworkPanelView({ aux: networkNav.panels.active, target });
  const isCompact = widthClass === "compact";
  const body = toNetworkSceneBody({ empty: presentation.empty, focus: networkNav.focus });
  const isGlobalEmpty = body.kind === "empty" && body.empty !== "filteredEmpty";
  const heading = isGlobalEmpty ? null : toFocusHeading({ focus: networkNav.focus, index });
  const hasCanvas = body.kind === "canvas";
  const fitRef = useCanvasFitHeight(hasCanvas && (immersive || !isCompact));
  const controlsPosition = toControlsPosition({ hasPanel: view !== null, widthClass });
  const isOverlayOpen = widthClass === "medium" && view !== null;
  const isInlinePanelOpen = !isCompact && view !== null;
  const focusIds = toNetworkSelectionIds({ index, presentation, scene, selection });
  const controlsCover = GRAPH_PERSON_CONTROLS_COVER[controlsPosition];
  const canvasCover = {
    ...controlsCover,
    right: isOverlayOpen ? NETWORK_SCENE.overlayCover : controlsCover.right,
  };
  const positions = withRestoredPositions({ positions: presentation.positions, restore });
  const decidedMiniMap = toMiniMapAuto({
    cover: GRAPH_PERSON_CONTROLS_COVER[toControlsPosition({ hasPanel: false, widthClass })],
    current: miniMapAuto,
    isPaneNarrowed: widthClass === "wide" && view !== null,
    layoutKey,
    pane: paneSize,
    positions,
    sceneKey,
  });
  if (decidedMiniMap !== miniMapAuto) setMiniMapAuto(decidedMiniMap);
  const isMiniMapOpen =
    miniMapMode === "auto" ? decidedMiniMap?.isOpen === true : miniMapMode === "shown";

  const panel = (
    <GraphNetworkPanel
      bookId={bookId}
      focusBucketId={focusBucketId}
      hasSelection={selection !== null}
      index={index}
      isCharacterOnMap={(characterId) => sceneValue.characters.has(characterId)}
      isPartial={presentation.notices.includes("networkTruncated")}
      labelOf={labelOf}
      onClose={onClearSelection}
      onExplore={networkNav.onExplore}
      onExploreAround={actions.makeCenter}
      onFindPath={(characterId) => actions.openPath({ from: characterId, origin: "details" })}
      onGroupTab={networkNav.onGroupTab}
      onOpenAggregate={sceneValue.onAggregateOpen}
      onOpenConnection={sceneValue.onConnectionOpen}
      onOpenEntry={networkNav.onOpenEntry}
      onOpenGroupMap={(bucketId) => {
        if (isCompact) onClearSelection();
        networkNav.onFocusGroup(bucketId);
      }}
      onOpenGroupMembers={networkNav.onOpenGroupMembers}
      onOpenTree={actions.openTree}
      onPickCharacter={networkNav.onPickCharacter}
      onRestoreFocus={onRestoreFocus}
      panels={networkNav.panels}
      reader={reader}
      relationshipActions={relationshipActions}
      resolveEntry={toPanelTarget}
      view={view}
      widthClass={widthClass}
    />
  );

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      <GraphNetworkNotices
        notices={networkNav.notices}
        onConfirmOverwrite={onConfirmOverwrite}
        onDismiss={networkNav.onDismissNotice}
        onDismissOverwrite={onDismissOverwrite}
        onResetBlocked={networkNav.onResetBlocked}
        onResetFilters={networkNav.onResetFilters}
        pendingOverwrite={pendingOverwrite}
        presentation={presentation}
      />
      <p className="sr-only" role="status">
        {body.kind === "empty" && body.empty === "filteredEmpty"
          ? `${tStates("filtered.title")} ${tStates("filtered.description")}`
          : null}
      </p>
      {heading === null ? null : (
        <GraphNetworkFocusBar
          heading={heading}
          onBack={() => networkNav.onFocusGroup(null)}
          onOpenMembers={
            heading.kind === "group" && view === null ? networkNav.onOpenMembers : null
          }
          scope={networkStatsScope}
        />
      )}
      {body.kind === "canvas" ? null : (
        <div
          className={cn(
            "flex gap-3",
            isInlinePanelOpen
              ? NETWORK_SCENE.canvas[toCanvasSize({ immersive, isCompact })]
              : "flex-1",
          )}
        >
          <div className="relative flex min-w-0 flex-1 flex-col">
            {body.kind === "empty" ? (
              <GraphNetworkEmptyState
                book={book}
                empty={body.empty}
                onResetFilters={networkNav.onResetFilters}
              />
            ) : (
              <GraphNetworkFocusUnconfirmedState reason={body.reason} />
            )}
            {widthClass === "medium" ? panel : null}
          </div>
          {isCompact ? panel : null}
          {widthClass === "wide" && view !== null ? (
            <div className="relative w-90 shrink-0">{panel}</div>
          ) : null}
        </div>
      )}
      {hasCanvas ? (
        <div className="flex gap-3">
          <div
            className={cn(
              "relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-soft",
              NETWORK_SCENE.canvas[toCanvasSize({ immersive, isCompact })],
            )}
            ref={fitRef}
          >
            <div className="relative min-h-0 flex-1 bg-radial from-card from-35% to-secondary/70">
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
                  badgeSpots: toNetworkBadgeSpotsOnce({
                    links: scene.links,
                    positions: presentation.positions,
                    restore,
                  }),
                  connectionsList:
                    presentation.aggregates.length + presentation.connections.length === 0
                      ? null
                      : {
                          aggregates: presentation.aggregates,
                          characters: presentation.characters,
                          clusters: presentation.clusters,
                          connections: presentation.connections,
                          onAggregateOpen: sceneValue.onAggregateOpen,
                          onConnectionOpen: sceneValue.onConnectionOpen,
                        },
                  cover: canvasCover,
                  emphasis: toNetworkEmphasis({ hover, index, presentation, scene, selection }),
                  focusRequest: networkNav.focusRequest,
                  focusZone:
                    scene.kind === "focus"
                      ? { label: scene.bucket.label, memberCount: scene.bucket.memberIds.length }
                      : null,
                  index,
                  miniMap:
                    isCompact || isOverlayOpen
                      ? null
                      : {
                          isOpen: isMiniMapOpen,
                          onToggle: () => setMiniMapMode(isMiniMapOpen ? "hidden" : "shown"),
                        },
                  onCameraChange: networkNav.onCameraChange,
                  onFocusSelected:
                    focusIds.length === 0 ? null : () => networkNav.onRequestFocus(focusIds),
                  onHoverChange: (target) =>
                    setHovered(target === null ? null : { sceneKey, target }),
                  onPaneSizeChange: (next) =>
                    setPaneSize((current) =>
                      current?.width === next.width && current.height === next.height
                        ? current
                        : next,
                    ),
                  onResetMap: networkNav.onResetMap,
                  selectedEdgeIds: toNetworkSelectedEdgeIds({
                    index,
                    presentation,
                    scene,
                    selection,
                  }),
                  statusId,
                }}
                onPaneClick={onClearSelection}
                person={null}
                placementKey={placementKey}
                positions={positions}
                sceneKey={sceneKey}
                value={sceneValue}
                viewport={networkNav.viewport ?? restore?.viewport ?? null}
              />
              {widthClass === "medium" ? panel : null}
            </div>
            <GraphNetworkLegend items={toNetworkLegendItems(scene)} />
          </div>
          {isCompact ? panel : null}
          {widthClass === "wide" && view !== null ? (
            <div className="relative w-90 shrink-0">{panel}</div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function isPaneResized({
  from,
  to,
}: {
  from: GraphPersonPaneSize;
  to: GraphPersonPaneSize;
}): boolean {
  const margin = NETWORK_SCENE.miniMapResizeMargin;
  return (
    Math.abs(to.width - from.width) > from.width * margin ||
    Math.abs(to.height - from.height) > from.height * margin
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

function toFocusHeading({
  focus,
  index,
}: {
  focus: NetworkFocusState;
  index: NetworkIndex;
}): Nullable<GraphNetworkFocusHeading> {
  switch (focus.kind) {
    case "confirmedMissing":
    case "none":
      return null;
    case "filteredEmpty":
      return {
        kind: "filtered",
        label: focus.bucket.label,
        totals: { linkedGroups: 0, members: 0 },
      };
    case "present":
      return {
        kind: "group",
        label: focus.bucket.label,
        totals: {
          linkedGroups: index.summaryByBucketId.get(focus.bucket.id)?.linkedGroupCount ?? 0,
          members: focus.bucket.memberIds.length,
        },
      };
    case "unconfirmed":
      return { kind: "unconfirmed" };
    default:
      return assertNever(focus);
  }
}

function toMiniMapAuto({
  cover,
  current,
  isPaneNarrowed,
  layoutKey,
  pane,
  positions,
  sceneKey,
}: {
  cover: GraphPersonCover;
  current: Nullable<NetworkMiniMapAuto>;
  isPaneNarrowed: boolean;
  layoutKey: string;
  pane: Nullable<GraphPersonPaneSize>;
  positions: GraphWorkspacePositions;
  sceneKey: string;
}): Nullable<NetworkMiniMapAuto> {
  if (pane === null) return current;
  const fits = (measured: GraphPersonPaneSize) =>
    fitsNetworkPane({ cover, pane: measured, positions });
  const decide = (measured: GraphPersonPaneSize): NetworkMiniMapAuto => ({
    isOpen: !fits(measured),
    layoutKey,
    narrowedPane: isPaneNarrowed ? measured : null,
    pane: isPaneNarrowed ? null : measured,
    sceneKey,
  });
  if (current === null || current.sceneKey !== sceneKey || current.layoutKey !== layoutKey) {
    return decide(pane);
  }
  const decidedPane = isPaneNarrowed ? current.narrowedPane : current.pane;
  if (current.isOpen && decidedPane !== pane && fits(pane)) return decide(pane);
  if (isPaneNarrowed) {
    return current.narrowedPane === pane ? current : { ...current, narrowedPane: pane };
  }
  if (current.narrowedPane === pane) return current;
  const settled = current.narrowedPane === null ? current : { ...current, narrowedPane: null };
  if (settled.pane === null) return { ...settled, pane };
  return isPaneResized({ from: settled.pane, to: pane }) ? decide(pane) : settled;
}

function toNetworkSceneBody({
  empty,
  focus,
}: {
  empty: Nullable<GraphPresentationEmpty>;
  focus: NetworkFocusState;
}): NetworkSceneBody {
  if (empty !== null && empty !== "filteredEmpty") return { empty, kind: "empty" };
  if (focus.kind === "filteredEmpty") return { empty: "filteredEmpty", kind: "empty" };
  if (focus.kind === "unconfirmed") return { kind: "unconfirmed", reason: focus.reason };
  if (empty !== null) return { empty, kind: "empty" };
  return { kind: "canvas" };
}
