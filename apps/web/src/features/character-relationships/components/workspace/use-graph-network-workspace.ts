"use client";

import type { CharacterGraphViewport, Nullable } from "@app/shared";

import { useEffect, useRef, useState } from "react";

import { assertNever } from "@/lib/assert-never";

import type { NetworkExpansion } from "../../model/workspace/graph-network-scene";
import type { NetworkTrackedGroup } from "../../model/workspace/graph-network-tracking";
import type {
  GraphWorkspaceParams,
  NetworkGrouping,
} from "../../model/workspace/graph-workspace-params";
import type {
  GraphNetworkPresentation,
  GraphWorkspacePresentation,
} from "../../model/workspace/graph-workspace-presentation";
import type {
  GraphReaderKey,
  GraphWorkspaceSceneRequest,
} from "../../model/workspace/graph-workspace-request";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphNetworkNotice, GraphNetworkNoticeKind } from "./graph-network-notices";
import type { GraphNetworkAuxPanel, GraphNetworkPanels } from "./graph-network-panel";
import type { GraphNetworkNavigation } from "./graph-network-scene";
import type { GraphToolbarNetwork } from "./graph-network-toolbar";
import type { GraphNetworkGroupTab, GraphSceneSelection } from "./graph-scene-context";
import type { GraphGenealogyFocusRequest } from "./graph-tree-scene-context";

import { useGraphWorkspaceScene } from "../../api/use-graph-workspace-queries";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import {
  EMPTY_NETWORK_EXPANSION,
  toNetworkLinkExplore,
  withMoreNetworkClusters,
  withMoreNetworkMembers,
  withNetworkFocus,
  withRevealedNetworkBucket,
} from "../../model/workspace/graph-network-scene";
import {
  findRecomposedNetworkGroups,
  isSameNetworkTracking,
  toNetworkTrackedGroups,
} from "../../model/workspace/graph-network-tracking";
import { toGraphSceneKey } from "../../model/workspace/graph-workspace-signature";
import { isNetworkSelectionOnCanvas } from "./graph-network-selection";
import { useNetworkBucketLabel } from "./use-network-bucket-label";

const NETWORK_WORKSPACE: {
  focusAttempts: number;
  unfilteredRequest: GraphWorkspaceSceneRequest;
} = {
  focusAttempts: 30,
  unfilteredRequest: { filters: { categories: [], types: [] }, kind: "network" },
};

export type GraphNetworkReturn = Pick<NetworkLocalState, "cameras" | "expansion" | "layoutNotice">;

type GraphNetworkLocal = {
  state: NetworkLocalState;
  update: (change: (state: NetworkLocalState) => NetworkLocalState) => void;
};

type GraphNetworkWorkspace = {
  nav: Nullable<GraphNetworkNavigation>;
  onClusterOpen: (bucketId: string) => void;
  toolbar: Nullable<GraphToolbarNetwork>;
};

type NetworkLayoutNotice =
  { bucketId: Nullable<string>; kind: "shown" } | { kind: "dismissed" } | { kind: "unseen" };

type NetworkLocalState = {
  blocked: Nullable<{ id: string; name: string }>;
  cameras: Readonly<Record<string, CharacterGraphViewport>>;
  carriedSelection: GraphSceneSelection;
  expansion: NetworkExpansion;
  focusKey: Nullable<string>;
  identityKey: string;
  isFocusMissing: boolean;
  isGroupFiltered: boolean;
  layoutNotice: NetworkLayoutNotice;
  pendingPick: Nullable<NetworkPendingPick>;
  recomposedFocusKey: Nullable<string>;
  resetEpoch: number;
  scopeKey: string;
  trackedGroups: readonly NetworkTrackedGroup[];
  trackedIdentity: string;
};

type NetworkPendingPick = { id: string; nonce: number };

type NetworkSceneFocus =
  { bucketId: string; kind: "returning" } | { kind: "revealed"; previousIds: ReadonlySet<string> };

type UseGraphNetworkWorkspaceInput = {
  auxPanel: {
    active: Nullable<GraphNetworkAuxPanel>;
    onChange: (panel: Nullable<GraphNetworkAuxPanel>) => void;
    triggerIds: Readonly<Record<GraphNetworkAuxPanel, string>>;
  };
  bookId: string;
  camera: {
    focusRequest: Nullable<GraphGenealogyFocusRequest>;
    nextNonce: () => number;
    request: (request: GraphGenealogyFocusRequest) => void;
  };
  hasActiveFilters: boolean;
  identityKey: string;
  isLayoutStale: boolean;
  isNetworkScene: boolean;
  isPlaceholder: boolean;
  local: GraphNetworkLocal;
  network: Nullable<GraphNetworkPresentation>;
  params: Pick<GraphWorkspaceParams, "networkFocus" | "networkGroup">;
  presentation: Nullable<GraphWorkspacePresentation>;
  reader: GraphReaderKey;
  selection: {
    live: GraphSceneSelection;
    onChange: (change: (selection: GraphSceneSelection) => GraphSceneSelection) => void;
    onOpen: (input: {
      selection: NonNullable<GraphSceneSelection>;
      trigger: Nullable<Element>;
    }) => void;
    raw: GraphSceneSelection;
  };
  statusId: string;
  urlActions: Pick<
    GraphWorkspaceState["actions"],
    | "clearNetworkFocus"
    | "focusNetworkGroup"
    | "resetFilters"
    | "resetNetworkMap"
    | "setNetworkGroup"
  >;
};

export function toGraphNetworkReturn(state: NetworkLocalState): GraphNetworkReturn {
  return { cameras: state.cameras, expansion: state.expansion, layoutNotice: state.layoutNotice };
}

export function toNetworkFocusBucketId(
  network: Nullable<GraphNetworkPresentation>,
): Nullable<string> {
  return network?.scene.kind === "focus" ? network.scene.bucket.id : null;
}

export function toNetworkSceneKeys({
  allowedIds,
  focusBucketId,
  identityKey,
  relayout,
  resetEpoch,
  restoreVersion,
  scopeKey,
}: {
  allowedIds: ReadonlySet<string>;
  focusBucketId: Nullable<string>;
  identityKey: string;
  relayout: number;
  resetEpoch: number;
  restoreVersion: Nullable<string>;
  scopeKey: string;
}): { layoutKey: string; sceneKey: string } {
  return {
    layoutKey: toGraphSceneKey([
      identityKey,
      focusBucketId,
      [...allowedIds].sort((left, right) => left.localeCompare(right)),
      relayout,
      restoreVersion,
    ]),
    sceneKey: toGraphSceneKey([scopeKey, focusBucketId, restoreVersion, resetEpoch]),
  };
}

export function useGraphNetworkLocal({
  carriesNetwork,
  identityKey,
  networkFocus,
  returning,
  scopeKey,
  selection,
}: {
  carriesNetwork: boolean;
  identityKey: string;
  networkFocus: Nullable<string>;
  returning: Nullable<GraphNetworkReturn>;
  scopeKey: string;
  selection: GraphSceneSelection;
}): GraphNetworkLocal {
  const [state, setState] = useState(() =>
    createNetworkLocalState({ identityKey, networkFocus, returning: null, scopeKey }),
  );
  if (state.identityKey !== identityKey) {
    const keepsScope = state.scopeKey === scopeKey;
    setState({
      ...createNetworkLocalState({
        identityKey,
        networkFocus,
        returning: returning ?? (keepsScope ? toGraphNetworkReturn(state) : null),
        scopeKey,
      }),
      carriedSelection: carriesNetwork ? selection : null,
      pendingPick: carriesNetwork ? state.pendingPick : null,
      resetEpoch: keepsScope ? state.resetEpoch : 0,
      trackedGroups: carriesNetwork ? state.trackedGroups : [],
      trackedIdentity: state.trackedIdentity,
    });
  }
  return { state, update: setState };
}

export function useGraphNetworkWorkspace({
  auxPanel,
  bookId,
  camera,
  hasActiveFilters,
  identityKey,
  isLayoutStale,
  isNetworkScene,
  isPlaceholder,
  local,
  network,
  params,
  presentation,
  reader,
  selection,
  statusId,
  urlActions,
}: UseGraphNetworkWorkspaceInput): GraphNetworkWorkspace {
  const toBucketLabel = useNetworkBucketLabel();
  const [isSearchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const clearedFocusKey = useRef<Nullable<string>>(null);
  const clearedRecomposedKey = useRef<Nullable<string>>(null);
  const sceneFocus = useRef<Nullable<NetworkSceneFocus>>(null);
  const unfilteredScene = useGraphWorkspaceScene({
    bookId,
    reader,
    request:
      isNetworkScene && isSearchOpen && hasActiveFilters
        ? NETWORK_WORKSPACE.unfilteredRequest
        : null,
  });
  const { state } = local;
  const isCurrent = state.identityKey === identityKey;
  const focusBucketId = toNetworkFocusBucketId(network);
  const missingFocusKey = network?.focusMissing === true ? params.networkFocus : null;
  const clearNetworkFocus = urlActions.clearNetworkFocus;
  const nodeIds =
    network === null || presentation === null
      ? []
      : [...presentation.characters.keys(), ...presentation.clusters.keys()];

  if (isCurrent && network !== null && state.focusKey !== params.networkFocus) {
    local.update((current) => ({
      ...current,
      expansion: withNetworkFocus({ bucketId: focusBucketId, expansion: current.expansion }),
      focusKey: params.networkFocus,
    }));
    const left = selection.raw;
    const isLeftBehind =
      left !== null &&
      left.kind !== "group" &&
      presentation !== null &&
      !isNetworkSelectionOnCanvas({ presentation, scene: network.scene, selection: left });
    if (isLeftBehind) selection.onChange((current) => (current === left ? null : current));
  }
  if (missingFocusKey !== null && !state.isFocusMissing) {
    local.update((current) => ({ ...current, isFocusMissing: true }));
  }
  if (focusBucketId !== null && state.isFocusMissing) {
    local.update((current) => ({ ...current, isFocusMissing: false }));
  }
  const pendingPick = state.pendingPick;
  if (network !== null && pendingPick !== null) {
    const pickBucketId = network.index.bucketIdByNodeId.get(pendingPick.id) ?? null;
    local.update((current) => ({
      ...current,
      expansion:
        pickBucketId === null
          ? current.expansion
          : withNetworkFocus({
              bucketId: pickBucketId,
              expansion: current.expansion,
              revealIds: [pendingPick.id],
            }),
      pendingPick: null,
    }));
    if (pickBucketId !== null) {
      camera.request({ ids: [pendingPick.id], nonce: pendingPick.nonce });
      selection.onChange(() => ({ id: pendingPick.id, kind: "character" }));
    }
  }

  const staleSelection =
    network !== null && selection.raw !== null && selection.live === null ? selection.raw : null;
  const isCarried = state.carriedSelection !== null && state.carriedSelection === selection.raw;
  const hasLiveSelection = network !== null && selection.live !== null;
  if (isCurrent && staleSelection !== null && !isCarried) {
    selection.onChange((current) => (current === staleSelection ? null : current));
  }
  if (isCurrent && hasLiveSelection && !isPlaceholder && state.carriedSelection !== null) {
    local.update((current) => ({ ...current, carriedSelection: null }));
  }

  const selectedGroupId = selection.raw?.kind === "group" ? selection.raw.id : null;
  const isSettled = isCurrent && network !== null && !isPlaceholder;
  const recomposedIds =
    isSettled && state.trackedIdentity !== identityKey
      ? findRecomposedNetworkGroups({ index: network.index, tracked: state.trackedGroups })
      : new Set<string>();
  const trackedGroups =
    network === null
      ? []
      : toNetworkTrackedGroups({
          bucketIds: [focusBucketId, selectedGroupId],
          index: network.index,
        });
  if (isSettled && state.trackedIdentity !== identityKey) {
    const isFocusRecomposed = focusBucketId !== null && recomposedIds.has(focusBucketId);
    local.update((current) => ({
      ...current,
      isGroupFiltered: current.isGroupFiltered || recomposedIds.size > 0,
      recomposedFocusKey: isFocusRecomposed ? params.networkFocus : null,
      trackedGroups,
      trackedIdentity: identityKey,
    }));
    if (selectedGroupId !== null && recomposedIds.has(selectedGroupId)) {
      selection.onChange((current) => (current?.kind === "group" ? null : current));
    }
  }
  if (
    isSettled &&
    state.trackedIdentity === identityKey &&
    !isSameNetworkTracking({ left: trackedGroups, right: state.trackedGroups })
  ) {
    local.update((current) => ({ ...current, trackedGroups }));
  }

  const layoutNotice = state.layoutNotice;
  if (isCurrent && network !== null && isLayoutStale && layoutNotice.kind === "unseen") {
    local.update((current) => ({
      ...current,
      layoutNotice: { bucketId: focusBucketId, kind: "shown" },
    }));
  }
  if (
    isCurrent &&
    network !== null &&
    layoutNotice.kind === "shown" &&
    layoutNotice.bucketId !== focusBucketId
  ) {
    local.update((current) => ({ ...current, layoutNotice: { kind: "dismissed" } }));
  }
  const showsLayoutNotice =
    isLayoutStale &&
    (layoutNotice.kind === "unseen" ||
      (layoutNotice.kind === "shown" && layoutNotice.bucketId === focusBucketId));

  useEffect(() => {
    if (missingFocusKey === null) {
      clearedFocusKey.current = null;
      return;
    }
    if (clearedFocusKey.current === missingFocusKey) return;
    clearedFocusKey.current = missingFocusKey;
    clearNetworkFocus();
  }, [clearNetworkFocus, missingFocusKey]);

  const { recomposedFocusKey } = state;
  useEffect(() => {
    if (recomposedFocusKey === null) {
      clearedRecomposedKey.current = null;
      return;
    }
    if (clearedRecomposedKey.current === recomposedFocusKey) return;
    clearedRecomposedKey.current = recomposedFocusKey;
    clearNetworkFocus();
  }, [clearNetworkFocus, recomposedFocusKey]);

  useEffect(() => {
    const pending = sceneFocus.current;
    if (pending === null) return;
    if (pending.kind === "returning") {
      if (focusBucketId !== null) return;
      sceneFocus.current = null;
      focusNodeWhenReady({ fallbackId: statusId, nodeId: pending.bucketId });
      return;
    }
    sceneFocus.current = null;
    focusNodeWhenReady({
      fallbackId: statusId,
      nodeId: nodeIds.find((id) => !pending.previousIds.has(id)) ?? null,
    });
  });

  function activeTrigger(): Nullable<Element> {
    return selection.raw === null ? document.activeElement : null;
  }

  function requestFocus(ids: readonly string[]) {
    if (ids.length === 0) return;
    camera.request({ ids, nonce: camera.nextNonce() });
  }

  function focusBucket(bucketId: Nullable<string>) {
    if (network === null) return;
    const key = bucketId === null ? null : (network.index.bucketById.get(bucketId)?.key ?? null);
    if (bucketId !== null && key === null) return;
    local.update((current) => ({
      ...current,
      expansion: withNetworkFocus({ bucketId, expansion: current.expansion }),
      isFocusMissing: false,
    }));
    if (key !== params.networkFocus) urlActions.focusNetworkGroup(key);
    if (bucketId !== null) {
      focusStatusSoon(statusId);
      return;
    }
    if (focusBucketId !== null) sceneFocus.current = { bucketId: focusBucketId, kind: "returning" };
  }

  function pickCharacter({
    characterId,
    trigger,
  }: {
    characterId: string;
    trigger: Nullable<Element>;
  }) {
    if (network === null) return;
    const bucketId = network.index.bucketIdByNodeId.get(characterId);
    const bucket = bucketId === undefined ? undefined : network.index.bucketById.get(bucketId);
    if (bucket === undefined) return;
    local.update((current) => ({
      ...current,
      expansion: withNetworkFocus({
        bucketId: bucket.id,
        expansion: current.expansion,
        revealIds: [characterId],
      }),
      isFocusMissing: false,
    }));
    if (bucket.key !== params.networkFocus) urlActions.focusNetworkGroup(bucket.key);
    selection.onOpen({ selection: { id: characterId, kind: "character" }, trigger });
    requestFocus([characterId]);
  }

  function openGroup({
    bucketId,
    tab,
    trigger,
  }: {
    bucketId: string;
    tab: GraphNetworkGroupTab;
    trigger: Nullable<Element>;
  }) {
    if (network === null || !network.index.bucketById.has(bucketId)) return;
    const { index } = network;
    if (network.scene.kind === "overview") {
      local.update((current) => ({
        ...current,
        expansion: withRevealedNetworkBucket({ bucketId, expansion: current.expansion, index }),
      }));
    }
    selection.onOpen({ selection: { id: bucketId, kind: "group", tab }, trigger });
  }

  function exploreLink({ aggregateId, bucketId }: { aggregateId: string; bucketId: string }) {
    if (network === null) return;
    const link = [...network.index.bucketLinks, ...network.scene.links].find(
      (entry) => entry.id === aggregateId,
    );
    if (link === undefined) return;
    const explore = toNetworkLinkExplore({ bucketId, index: network.index, link });
    const key = network.index.bucketById.get(bucketId)?.key;
    if (explore === null || key === undefined) return;
    local.update((current) => ({
      ...current,
      carriedSelection: null,
      expansion: withNetworkFocus({
        bucketId,
        expansion: current.expansion,
        revealIds: explore.revealIds,
      }),
      isFocusMissing: false,
    }));
    selection.onChange(() => null);
    if (key !== params.networkFocus) urlActions.focusNetworkGroup(key);
    focusStatusSoon(statusId);
  }

  function resetBlocked() {
    const blocked = state.blocked;
    if (blocked === null) return;
    const unfiltered = unfilteredScene.data;
    const index =
      unfiltered?.kind === "graph"
        ? buildNetworkIndex({ graph: unfiltered.graph, grouping: params.networkGroup })
        : null;
    const bucketId = index?.bucketIdByNodeId.get(blocked.id);
    const key = bucketId === undefined ? undefined : index?.bucketById.get(bucketId)?.key;
    const pick = { id: blocked.id, nonce: camera.nextNonce() };
    local.update((current) => ({ ...current, blocked: null, pendingPick: pick }));
    urlActions.resetFilters();
    if (key !== undefined && key !== params.networkFocus) urlActions.focusNetworkGroup(key);
    focusStatusSoon(statusId);
  }

  function dismissNotice(kind: GraphNetworkNoticeKind) {
    switch (kind) {
      case "blocked":
        local.update((current) => ({ ...current, blocked: null }));
        break;
      case "focusMissing":
        local.update((current) => ({ ...current, isFocusMissing: false }));
        break;
      case "groupFiltered":
        local.update((current) => ({ ...current, isGroupFiltered: false }));
        break;
      case "layoutStale":
        local.update((current) => ({ ...current, layoutNotice: { kind: "dismissed" } }));
        break;
      case "staleSelection":
        local.update((current) => ({ ...current, carriedSelection: null }));
        selection.onChange(() => null);
        break;
      default:
        assertNever(kind);
    }
    focusStatusSoon(statusId);
  }

  function revealMore(change: (expansion: NetworkExpansion) => NetworkExpansion) {
    sceneFocus.current = { kind: "revealed", previousIds: new Set(nodeIds) };
    local.update((current) => ({ ...current, expansion: change(current.expansion) }));
  }

  function pickGroup(bucketId: string) {
    if (network === null || !network.index.bucketById.has(bucketId)) return;
    const { index } = network;
    local.update((current) => ({
      ...current,
      expansion: withRevealedNetworkBucket({ bucketId, expansion: current.expansion, index }),
      isFocusMissing: false,
    }));
    if (params.networkFocus !== null) urlActions.focusNetworkGroup(null);
    selection.onOpen({
      selection: { id: bucketId, kind: "group", tab: "overview" },
      trigger: searchInput.current,
    });
    requestFocus([bucketId]);
  }

  function changeGrouping(grouping: NetworkGrouping) {
    const keepsBuckets =
      grouping === params.networkGroup || network?.index.effectiveGrouping === grouping;
    if (!keepsBuckets) selection.onChange(withoutGroupingSelection);
    urlActions.setNetworkGroup(grouping);
  }

  function resetMap() {
    local.update((current) => ({
      ...current,
      blocked: null,
      cameras: {},
      carriedSelection: null,
      expansion: EMPTY_NETWORK_EXPANSION,
      isFocusMissing: false,
      isGroupFiltered: false,
      resetEpoch: current.resetEpoch + 1,
    }));
    selection.onChange(() => null);
    urlActions.resetNetworkMap();
    focusStatusSoon(statusId);
  }

  const shownExpansion = state.expansion;
  const isMapChanged =
    params.networkGroup !== "group" ||
    hasActiveFilters ||
    params.networkFocus !== null ||
    selection.raw !== null ||
    shownExpansion.extraClusters > 0 ||
    shownExpansion.revealedBucketIds.length > 0 ||
    shownExpansion.focus.pages > 0 ||
    shownExpansion.focus.revealedIds.length > 0;
  const panels: GraphNetworkPanels = {
    active: auxPanel.active,
    onClose: () => auxPanel.onChange(null),
    onGroupingChange: changeGrouping,
    onOpen: auxPanel.onChange,
    onRestoreFocus: (panel) => focusElementSoon(auxPanel.triggerIds[panel]),
    requestedGrouping: params.networkGroup,
  };
  const unfilteredData = unfilteredScene.data;
  const toolbar: Nullable<GraphToolbarNetwork> =
    network === null
      ? null
      : {
          effectiveGrouping: network.index.effectiveGrouping,
          panels,
          resetKey: state.resetEpoch,
          search: {
            blockedNodes:
              hasActiveFilters && unfilteredData?.kind === "graph"
                ? unfilteredData.graph.nodes.filter((node) => !network.index.nodeById.has(node.id))
                : [],
            index: network.index,
            inputRef: searchInput,
            labelOf: (bucket) => toBucketLabel(bucket.label),
            onOpenChange: setSearchOpen,
            onPickBlocked: (node) =>
              local.update((current) => ({
                ...current,
                blocked: { id: node.id, name: node.displayName },
              })),
            onPickCharacter: (characterId) =>
              pickCharacter({ characterId, trigger: searchInput.current }),
            onPickGroup: pickGroup,
          },
          triggerIds: auxPanel.triggerIds,
        };
  const cameraKey = toGraphSceneKey([state.scopeKey, focusBucketId]);
  const nav: Nullable<GraphNetworkNavigation> =
    network === null
      ? null
      : {
          focusRequest: camera.focusRequest,
          notices: toNetworkNotices({
            blocked: state.blocked,
            isFocusMissing: state.isFocusMissing,
            isGroupFiltered: state.isGroupFiltered,
            isLayoutStale: showsLayoutNotice,
            staleSelection: isCarried ? staleSelection : null,
          }),
          onCameraChange: (viewport) =>
            local.update((current) => ({
              ...current,
              cameras: { ...current.cameras, [cameraKey]: viewport },
            })),
          onDismissNotice: dismissNotice,
          onExplore: exploreLink,
          onFocusGroup: focusBucket,
          onGroupTab: (tab) =>
            selection.onChange((current) =>
              current?.kind === "group" ? { ...current, tab } : current,
            ),
          onMoreClusters: () =>
            revealMore((expansion) => withMoreNetworkClusters({ expansion, index: network.index })),
          onMoreMembers: () =>
            revealMore((expansion) =>
              withMoreNetworkMembers(withNetworkFocus({ bucketId: focusBucketId, expansion })),
            ),
          onOpenGroup: (bucketId) => openGroup({ bucketId, tab: "overview", trigger: null }),
          onOpenMembers: () => {
            if (focusBucketId === null) return;
            openGroup({ bucketId: focusBucketId, tab: "members", trigger: activeTrigger() });
          },
          onPickCharacter: (characterId) =>
            pickCharacter({ characterId, trigger: activeTrigger() }),
          onRequestFocus: requestFocus,
          onResetBlocked: resetBlocked,
          onResetFilters: () => {
            urlActions.resetFilters();
            focusStatusSoon(statusId);
          },
          onResetMap: isMapChanged ? resetMap : null,
          panels,
          viewport: state.cameras[cameraKey] ?? null,
        };

  return {
    nav,
    onClusterOpen: (bucketId) => {
      const current = selection.raw;
      if (current?.kind === "group" && current.id === bucketId) return;
      openGroup({ bucketId, tab: "overview", trigger: activeTrigger() });
    },
    toolbar,
  };
}

function createNetworkLocalState({
  identityKey,
  networkFocus,
  returning,
  scopeKey,
}: {
  identityKey: string;
  networkFocus: Nullable<string>;
  returning: Nullable<GraphNetworkReturn>;
  scopeKey: string;
}): NetworkLocalState {
  return {
    blocked: null,
    cameras: returning?.cameras ?? {},
    carriedSelection: null,
    expansion: returning?.expansion ?? EMPTY_NETWORK_EXPANSION,
    focusKey: networkFocus,
    identityKey,
    isFocusMissing: false,
    isGroupFiltered: false,
    layoutNotice: returning?.layoutNotice ?? { kind: "unseen" },
    pendingPick: null,
    recomposedFocusKey: null,
    resetEpoch: 0,
    scopeKey,
    trackedGroups: [],
    trackedIdentity: identityKey,
  };
}

function focusElementSoon(elementId: string): void {
  requestAnimationFrame(() => document.getElementById(elementId)?.focus());
}

function focusNodeWhenReady({
  fallbackId,
  nodeId,
}: {
  fallbackId: string;
  nodeId: Nullable<string>;
}): void {
  const selector =
    nodeId === null ? null : `.react-flow__node[data-id="${CSS.escape(nodeId)}"] button`;
  let attempt = 0;
  const tryFocus = () => {
    const element = selector === null ? null : document.querySelector<HTMLElement>(selector);
    element?.focus({ preventScroll: true });
    if (element !== null && document.activeElement === element) return;
    attempt += 1;
    if (selector !== null && attempt < NETWORK_WORKSPACE.focusAttempts) {
      requestAnimationFrame(tryFocus);
      return;
    }
    document.getElementById(fallbackId)?.focus();
  };
  requestAnimationFrame(tryFocus);
}

function focusStatusSoon(statusId: string): void {
  requestAnimationFrame(() => document.getElementById(statusId)?.focus());
}

function toNetworkNotices({
  blocked,
  isFocusMissing,
  isGroupFiltered,
  isLayoutStale,
  staleSelection,
}: {
  blocked: NetworkLocalState["blocked"];
  isFocusMissing: boolean;
  isGroupFiltered: boolean;
  isLayoutStale: boolean;
  staleSelection: GraphSceneSelection;
}): GraphNetworkNotice[] {
  const notices: GraphNetworkNotice[] = [];
  if (blocked !== null) notices.push({ kind: "blocked", name: blocked.name });
  if (isFocusMissing) notices.push({ kind: "focusMissing" });
  if (isGroupFiltered) notices.push({ kind: "groupFiltered" });
  if (staleSelection !== null) {
    notices.push({ kind: "staleSelection", selection: staleSelection.kind });
  }
  if (isLayoutStale) notices.push({ kind: "layoutStale" });
  return notices;
}

function withoutGroupingSelection(selection: GraphSceneSelection): GraphSceneSelection {
  return selection?.kind === "group" || selection?.kind === "aggregate" ? null : selection;
}
