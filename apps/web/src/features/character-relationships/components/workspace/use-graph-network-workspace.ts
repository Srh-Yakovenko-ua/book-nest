"use client";

import type { CharacterGraphView, CharacterGraphViewport, Nullable } from "@app/shared";

import { useEffect, useRef, useState } from "react";

import { assertNever } from "@/lib/assert-never";

import type {
  NetworkBlockedTarget,
  NetworkFilterKind,
  NetworkGroupFilterOption,
} from "../../model/workspace/graph-network-filters";
import type { GraphNetworkFocusMemory } from "../../model/workspace/graph-network-focus-memory";
import type { NetworkBucket, NetworkIndex } from "../../model/workspace/graph-network-index";
import type { GraphNetworkGroupTab } from "../../model/workspace/graph-network-panel-memory";
import type {
  NetworkFocusState,
  NetworkUnfilteredScope,
} from "../../model/workspace/graph-network-scope";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type {
  GraphNetworkPresentation,
  GraphWorkspacePresentation,
} from "../../model/workspace/graph-workspace-presentation";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphNetworkNotice, GraphNetworkNoticeKind } from "./graph-network-notices";
import type { GraphNetworkAuxPanel, GraphNetworkPanels } from "./graph-network-panel";
import type { GraphNetworkNavigation } from "./graph-network-scene";
import type { GraphToolbarNetwork } from "./graph-network-toolbar";
import type { GraphSceneSelection, GraphSelectionTrigger } from "./graph-scene-context";
import type { GraphGenealogyFocusRequest } from "./graph-tree-scene-context";

import {
  toNetworkBlockingFilters,
  toNetworkGroupFilterOptions,
  withoutNetworkFilters,
} from "../../model/workspace/graph-network-filters";
import {
  createGraphNetworkFocusMemory,
  leaveGraphNetworkFocus,
  settleGraphNetworkFocusRestore,
} from "../../model/workspace/graph-network-focus-memory";
import { toNetworkBucketId } from "../../model/workspace/graph-network-index";
import { toNetworkFocusState } from "../../model/workspace/graph-network-scope";
import { toGraphSceneKey } from "../../model/workspace/graph-workspace-signature";
import { GRAPH_NETWORK_PANEL } from "./graph-network-panel";
import { isNetworkSelectionLive, isNetworkSelectionOnCanvas } from "./graph-network-selection";
import { useNetworkBucketLabel } from "./use-network-bucket-label";

const NETWORK_WORKSPACE = {
  focusAttempts: 30,
  selectedTab: '[role="tab"][aria-selected="true"]',
} as const;

export type GraphNetworkReturn = Pick<NetworkLocalState, "cameras" | "layoutNotice">;

type GraphNetworkLocal = {
  state: NetworkLocalState;
  update: (change: (state: NetworkLocalState) => NetworkLocalState) => void;
};

type GraphNetworkWorkspace = {
  filterGroups: readonly NetworkGroupFilterOption[];
  nav: Nullable<GraphNetworkNavigation>;
  onClusterOpen: (bucketId: string) => void;
  toolbar: Nullable<GraphToolbarNetwork>;
};

type NetworkBlockedNotice = {
  filters: readonly NetworkFilterKind[];
  id: string;
  name: string;
  target: NetworkBlockedTarget["kind"];
};

type NetworkLayoutNotice =
  { bucketId: Nullable<string>; kind: "shown" } | { kind: "dismissed" } | { kind: "unseen" };

type NetworkLocalState = {
  blocked: Nullable<NetworkBlockedNotice>;
  cameras: Readonly<Record<string, CharacterGraphViewport>>;
  carriedSelection: GraphSceneSelection;
  focusKey: Nullable<string>;
  focusMemory: GraphNetworkFocusMemory;
  identityKey: string;
  isFocusMissing: boolean;
  layoutNotice: NetworkLayoutNotice;
  overviewSelection: GraphSceneSelection;
  pendingPick: Nullable<NetworkPendingPick>;
  resetEpoch: number;
  scopeKey: string;
};

type NetworkPendingPick = { id: string; kind: NetworkBlockedTarget["kind"]; nonce: number };

type UseGraphNetworkWorkspaceInput = {
  auxPanel: {
    active: Nullable<GraphNetworkAuxPanel>;
    onChange: (panel: Nullable<GraphNetworkAuxPanel>) => void;
    triggerIds: Readonly<Record<GraphNetworkAuxPanel, string>>;
  };
  camera: {
    focusRequest: Nullable<GraphGenealogyFocusRequest>;
    nextNonce: () => number;
    request: (request: GraphGenealogyFocusRequest) => void;
  };
  fetched: Nullable<CharacterGraphView>;
  hasActiveFilters: boolean;
  identityKey: string;
  isLayoutStale: boolean;
  isPlaceholder: boolean;
  local: GraphNetworkLocal;
  network: Nullable<GraphNetworkPresentation>;
  params: Pick<
    GraphWorkspaceParams,
    "categories" | "networkFocus" | "networkGroups" | "networkRoles" | "types"
  >;
  presentation: Nullable<GraphWorkspacePresentation>;
  selection: {
    live: GraphSceneSelection;
    onChange: (change: (selection: GraphSceneSelection) => GraphSceneSelection) => void;
    onOpen: (input: {
      selection: NonNullable<GraphSceneSelection>;
      trigger: GraphSelectionTrigger;
    }) => void;
    raw: GraphSceneSelection;
  };
  statusId: string;
  unfiltered: NetworkUnfilteredScope;
  urlActions: Pick<
    GraphWorkspaceState["actions"],
    | "clearNetworkFocus"
    | "focusNetworkGroup"
    | "resetNetworkFilters"
    | "resetNetworkMap"
    | "setNetworkFilters"
  >;
};

export function toGraphNetworkReturn(state: NetworkLocalState): GraphNetworkReturn {
  return { cameras: state.cameras, layoutNotice: state.layoutNotice };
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
      overviewSelection: carriesNetwork ? state.overviewSelection : null,
      pendingPick: carriesNetwork ? state.pendingPick : null,
      resetEpoch: keepsScope ? state.resetEpoch : 0,
    });
  }
  return { state, update: setState };
}

export function useGraphNetworkWorkspace({
  auxPanel,
  camera,
  fetched,
  hasActiveFilters,
  identityKey,
  isLayoutStale,
  isPlaceholder,
  local,
  network,
  params,
  presentation,
  selection,
  statusId,
  unfiltered,
  urlActions,
}: UseGraphNetworkWorkspaceInput): GraphNetworkWorkspace {
  const toBucketLabel = useNetworkBucketLabel();
  const searchInput = useRef<HTMLInputElement>(null);
  const clearedFocusKey = useRef<Nullable<string>>(null);
  const returningBucketId = useRef<Nullable<string>>(null);
  const { state } = local;
  const isCurrent = state.identityKey === identityKey;
  const focusBucketId = toNetworkFocusBucketId(network);
  const unfilteredIndex =
    unfiltered.kind === "complete" || unfiltered.kind === "provisional" ? unfiltered.index : null;
  const focus: Nullable<NetworkFocusState> =
    network === null
      ? null
      : toNetworkFocusState({
          bucketId: params.networkFocus === null ? null : toNetworkBucketId(params.networkFocus),
          filtered: network.index,
          unfiltered,
        });
  const missingFocusKey = focus?.kind === "confirmedMissing" ? params.networkFocus : null;
  const clearNetworkFocus = urlActions.clearNetworkFocus;

  if (isCurrent && network !== null && state.focusKey !== params.networkFocus) {
    const isBackToOverview = state.focusKey !== null && params.networkFocus === null;
    const left = selection.raw;
    local.update((current) => ({
      ...current,
      focusKey: params.networkFocus,
      focusMemory: leaveGraphNetworkFocus({
        from: current.focusKey,
        memory: current.focusMemory,
        scope: identityKey,
        selection: left,
        to: params.networkFocus,
        via: "history",
      }),
    }));
    if (isBackToOverview) {
      const restored = toLiveSelection({ network, selection: state.overviewSelection });
      selection.onChange(() => restored);
    }
    const isLeftBehind =
      !isBackToOverview &&
      left !== null &&
      !isSelectionOnLevel({ network, presentation, selection: left });
    if (isLeftBehind) selection.onChange((current) => (current === left ? null : current));
  }
  if (
    isCurrent &&
    network !== null &&
    !isPlaceholder &&
    state.focusKey === params.networkFocus &&
    state.focusMemory.restore.kind === "pending"
  ) {
    const settled = settleGraphNetworkFocusRestore({
      focusKey: params.networkFocus,
      isRestorable: (candidate) =>
        isNetworkSelectionLive({ network, selection: candidate }) &&
        isSelectionOnLevel({ network, presentation, selection: candidate }),
      memory: state.focusMemory,
      scope: identityKey,
    });
    local.update((current) => ({ ...current, focusMemory: settled.memory }));
    const { restored } = settled;
    if (restored !== null) selection.onChange(() => restored.selection);
  }
  const isOverviewSettled =
    isCurrent && network !== null && params.networkFocus === null && state.focusKey === null;
  if (isOverviewSettled && state.overviewSelection !== selection.raw) {
    local.update((current) => ({ ...current, overviewSelection: selection.raw }));
  }
  if (missingFocusKey !== null && !state.isFocusMissing) {
    local.update((current) => ({ ...current, isFocusMissing: true }));
  }
  if (focusBucketId !== null && state.isFocusMissing) {
    local.update((current) => ({ ...current, isFocusMissing: false }));
  }
  const pendingPick = state.pendingPick;
  if (isCurrent && network !== null && !isPlaceholder && pendingPick !== null) {
    local.update((current) => ({ ...current, pendingPick: null }));
    const picked = toPickedSelection({ network, pick: pendingPick });
    if (picked !== null) {
      camera.request({ ids: [pendingPick.id], nonce: pendingPick.nonce });
      selection.onChange(() => picked);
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

  useEffect(() => {
    const bucketId = returningBucketId.current;
    if (bucketId === null || focusBucketId !== null) return;
    returningBucketId.current = null;
    focusNodeWhenReady({ fallbackId: statusId, nodeId: bucketId });
  });

  function activeTrigger(targetId: string): GraphSelectionTrigger {
    if (selection.raw === null) return document.activeElement;
    return () => findNetworkNode(targetId) ?? document.getElementById(statusId);
  }

  function restoreOverviewSelection() {
    if (network === null) return;
    const restored = toLiveSelection({ network, selection: state.overviewSelection });
    selection.onChange(() => restored);
  }

  function requestFocus(ids: readonly string[]) {
    if (ids.length === 0) return;
    camera.request({ ids, nonce: camera.nextNonce() });
  }

  function navigate(key: Nullable<string>) {
    const left = selection.raw;
    local.update((current) => ({
      ...current,
      focusKey: key,
      focusMemory: leaveGraphNetworkFocus({
        from: current.focusKey,
        memory: current.focusMemory,
        scope: identityKey,
        selection: left,
        to: key,
        via: "explicit",
      }),
      isFocusMissing: false,
    }));
    if (key !== params.networkFocus) urlActions.focusNetworkGroup(key);
  }

  function focusBucket(bucketId: Nullable<string>) {
    if (network === null) return;
    const key = bucketId === null ? null : (network.index.bucketById.get(bucketId)?.key ?? null);
    if (bucketId !== null && key === null) return;
    if (bucketId === null && params.networkFocus !== null) restoreOverviewSelection();
    navigate(key);
    if (bucketId !== null || focusBucketId === null) {
      focusStatusSoon(statusId);
      return;
    }
    returningBucketId.current = focusBucketId;
  }

  function pickCharacter({
    characterId,
    trigger,
  }: {
    characterId: string;
    trigger: GraphSelectionTrigger;
  }) {
    if (network === null) return;
    const bucket = toNodeBucket({ index: network.index, nodeId: characterId });
    if (bucket === null) return;
    navigate(bucket.key);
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
    trigger: GraphSelectionTrigger;
  }) {
    if (network === null || !network.index.bucketById.has(bucketId)) return;
    selection.onOpen({ selection: { id: bucketId, kind: "group", tab }, trigger });
  }

  function openGroupMembers(bucketId: string) {
    if (network === null) return;
    const key = network.index.bucketById.get(bucketId)?.key;
    if (key === undefined) return;
    navigate(key);
    openGroup({ bucketId, tab: "members", trigger: null });
    focusSelectedTabSoon(statusId);
  }

  function exploreLink({ aggregateId, bucketId }: { aggregateId: string; bucketId: string }) {
    if (network === null) return;
    const isLinkEnd = [...network.index.bucketLinks, ...network.scene.links].some(
      (link) =>
        link.id === aggregateId && (link.sourceId === bucketId || link.targetId === bucketId),
    );
    if (!isLinkEnd || !network.index.bucketById.has(bucketId)) return;
    local.update((current) => ({ ...current, carriedSelection: null }));
    openGroupMembers(bucketId);
  }

  function pickBlocked(target: NetworkBlockedTarget) {
    if (unfilteredIndex === null) return;
    const filters = toNetworkBlockingFilters({
      fetchedIds: fetched === null ? null : new Set(fetched.nodes.map((node) => node.id)),
      filters: params,
      scope: unfilteredIndex,
      target,
    });
    const blocked: NetworkBlockedNotice =
      target.kind === "group"
        ? {
            filters,
            id: target.bucket.id,
            name: toBucketLabel(target.bucket.label),
            target: "group",
          }
        : { filters, id: target.node.id, name: target.node.displayName, target: "character" };
    local.update((current) => ({ ...current, blocked }));
  }

  function resetBlocked() {
    const blocked = state.blocked;
    if (blocked === null) return;
    const characterBucket =
      blocked.target === "character"
        ? toNodeBucket({ index: unfilteredIndex, nodeId: blocked.id })
        : null;
    const key = blocked.target === "group" ? null : (characterBucket?.key ?? params.networkFocus);
    const pick: NetworkPendingPick = {
      id: blocked.id,
      kind: blocked.target,
      nonce: camera.nextNonce(),
    };
    local.update((current) => ({ ...current, blocked: null, pendingPick: pick }));
    urlActions.setNetworkFilters(
      withoutNetworkFilters({ filters: params, kinds: blocked.filters }),
    );
    if (key === null && params.networkFocus !== null) restoreOverviewSelection();
    if (key !== null && key !== params.networkFocus) selection.onChange(() => null);
    navigate(key);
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

  function pickGroup(bucketId: string) {
    if (network === null || !network.index.bucketById.has(bucketId)) return;
    navigate(null);
    selection.onOpen({
      selection: { id: bucketId, kind: "group", tab: "members" },
      trigger: searchInput.current,
    });
    requestFocus([bucketId]);
  }

  function resetMap() {
    local.update((current) => ({
      ...current,
      blocked: null,
      cameras: {},
      carriedSelection: null,
      focusKey: null,
      focusMemory: createGraphNetworkFocusMemory(current.identityKey),
      isFocusMissing: false,
      overviewSelection: null,
      resetEpoch: current.resetEpoch + 1,
    }));
    selection.onChange(() => null);
    urlActions.resetNetworkMap();
    focusStatusSoon(statusId);
  }

  const isMapChanged = hasActiveFilters || params.networkFocus !== null || selection.raw !== null;
  const panels: GraphNetworkPanels = {
    active: auxPanel.active,
    isFocusRestored: state.focusMemory.restore.kind !== "none",
    onClose: () => auxPanel.onChange(null),
    onOpen: auxPanel.onChange,
    onRestoreFocus: (panel) => focusElementSoon(auxPanel.triggerIds[panel]),
  };
  const filterGroups = toNetworkGroupFilterOptions({
    labelOf: toBucketLabel,
    scopes: [unfilteredIndex, network?.index ?? null].flatMap((index) =>
      index === null ? [] : [index],
    ),
    selected: params.networkGroups,
  });
  const blockedScope = hasActiveFilters ? unfilteredIndex : null;
  const toolbar: Nullable<GraphToolbarNetwork> =
    network === null
      ? null
      : {
          filterGroups,
          panels,
          resetKey: state.resetEpoch,
          search: {
            blockedBuckets: blockedScope?.buckets ?? [],
            blockedGroupOf: (characterId) => {
              const bucket = toNodeBucket({ index: blockedScope, nodeId: characterId });
              return bucket === null ? null : toBucketLabel(bucket.label);
            },
            blockedNodes: blockedScope === null ? [] : [...blockedScope.nodeById.values()],
            index: network.index,
            inputRef: searchInput,
            isPartial:
              presentation?.notices.includes("networkTruncated") === true ||
              unfiltered.kind === "provisional" ||
              (hasActiveFilters && unfilteredIndex === null),
            labelOf: (bucket) => toBucketLabel(bucket.label),
            onPickBlocked: (node) => pickBlocked({ kind: "character", node }),
            onPickBlockedGroup: (bucket) => pickBlocked({ bucket, kind: "group" }),
            onPickCharacter: (characterId) =>
              pickCharacter({ characterId, trigger: searchInput.current }),
            onPickGroup: pickGroup,
          },
        };
  const cameraKey = toGraphSceneKey([state.scopeKey, focusBucketId]);
  const nav: Nullable<GraphNetworkNavigation> =
    network === null || focus === null
      ? null
      : {
          focus,
          focusRequest: camera.focusRequest,
          notices: toNetworkNotices({
            blocked: state.blocked,
            isFocusMissing: state.isFocusMissing,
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
          onOpenEntry: (entry) => selection.onOpen({ selection: entry, trigger: null }),
          onOpenGroupMembers: openGroupMembers,
          onOpenMembers: () => {
            if (focusBucketId === null) return;
            openGroup({
              bucketId: focusBucketId,
              tab: "members",
              trigger: activeTrigger(focusBucketId),
            });
          },
          onPickCharacter: (characterId) =>
            pickCharacter({ characterId, trigger: activeTrigger(characterId) }),
          onRequestFocus: requestFocus,
          onResetBlocked: resetBlocked,
          onResetFilters: () => {
            urlActions.resetNetworkFilters();
            focusStatusSoon(statusId);
          },
          onResetMap: isMapChanged ? resetMap : null,
          panels,
          viewport: state.cameras[cameraKey] ?? null,
        };

  return {
    filterGroups,
    nav,
    onClusterOpen: (bucketId) => {
      const current = selection.raw;
      if (current?.kind === "group" && current.id === bucketId) return;
      openGroup({ bucketId, tab: "members", trigger: activeTrigger(bucketId) });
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
    focusKey: networkFocus,
    focusMemory: createGraphNetworkFocusMemory(identityKey),
    identityKey,
    isFocusMissing: false,
    layoutNotice: returning?.layoutNotice ?? { kind: "unseen" },
    overviewSelection: null,
    pendingPick: null,
    resetEpoch: 0,
    scopeKey,
  };
}

function findNetworkNode(nodeId: string): Nullable<HTMLElement> {
  return document.querySelector<HTMLElement>(
    `.react-flow__node[data-id="${CSS.escape(nodeId)}"] button`,
  );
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
  let attempt = 0;
  const tryFocus = () => {
    const element = nodeId === null ? null : findNetworkNode(nodeId);
    element?.focus({ preventScroll: true });
    if (element !== null && document.activeElement === element) return;
    attempt += 1;
    if (nodeId !== null && attempt < NETWORK_WORKSPACE.focusAttempts) {
      requestAnimationFrame(tryFocus);
      return;
    }
    document.getElementById(fallbackId)?.focus();
  };
  requestAnimationFrame(tryFocus);
}

function focusSelectedTabSoon(fallbackId: string): void {
  requestAnimationFrame(() => {
    const tab = document
      .getElementById(GRAPH_NETWORK_PANEL.id)
      ?.querySelector<HTMLElement>(NETWORK_WORKSPACE.selectedTab);
    (tab ?? document.getElementById(fallbackId))?.focus();
  });
}

function focusStatusSoon(statusId: string): void {
  requestAnimationFrame(() => document.getElementById(statusId)?.focus());
}

function isSelectionOnLevel({
  network,
  presentation,
  selection,
}: {
  network: GraphNetworkPresentation;
  presentation: Nullable<GraphWorkspacePresentation>;
  selection: NonNullable<GraphSceneSelection>;
}): boolean {
  if (selection.kind === "group" && selection.id === toNetworkFocusBucketId(network)) return true;
  if (presentation === null) return true;
  return isNetworkSelectionOnCanvas({ presentation, scene: network.scene, selection });
}

function toLiveSelection({
  network,
  selection,
}: {
  network: GraphNetworkPresentation;
  selection: GraphSceneSelection;
}): GraphSceneSelection {
  if (selection === null) return null;
  return isNetworkSelectionLive({ network, selection }) ? selection : null;
}

function toNetworkNotices({
  blocked,
  isFocusMissing,
  isLayoutStale,
  staleSelection,
}: {
  blocked: NetworkLocalState["blocked"];
  isFocusMissing: boolean;
  isLayoutStale: boolean;
  staleSelection: GraphSceneSelection;
}): GraphNetworkNotice[] {
  const notices: GraphNetworkNotice[] = [];
  if (blocked !== null) {
    notices.push({
      filters: blocked.filters,
      kind: "blocked",
      name: blocked.name,
      target: blocked.target,
    });
  }
  if (isFocusMissing) notices.push({ kind: "focusMissing" });
  if (staleSelection !== null) {
    notices.push({ kind: "staleSelection", selection: staleSelection.kind });
  }
  if (isLayoutStale) notices.push({ kind: "layoutStale" });
  return notices;
}

function toNodeBucket({
  index,
  nodeId,
}: {
  index: Nullable<NetworkIndex>;
  nodeId: string;
}): Nullable<NetworkBucket> {
  const bucketId = index?.bucketIdByNodeId.get(nodeId);
  return (bucketId === undefined ? undefined : index?.bucketById.get(bucketId)) ?? null;
}

function toPickedSelection({
  network,
  pick,
}: {
  network: GraphNetworkPresentation;
  pick: NetworkPendingPick;
}): GraphSceneSelection {
  switch (pick.kind) {
    case "character":
      return network.index.nodeById.has(pick.id) ? { id: pick.id, kind: "character" } : null;
    case "group":
      return network.index.bucketById.has(pick.id)
        ? { id: pick.id, kind: "group", tab: "members" }
        : null;
    default:
      return assertNever(pick.kind);
  }
}
