"use client";

import type { BookDetailsView, CharacterGraphViewport, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { RetryableQuery } from "@/lib/content-state";

import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Segmented } from "@/components/ui/segmented";
import { retryFailedQueries } from "@/lib/content-state";
import { cn } from "@/lib/utils";

import type { RelationshipGraphPoint } from "../../model/relationship-graph-layout";
import type { RelationshipGraphLayoutKey } from "../../model/relationship-graph-scope";
import type { RelationshipScope } from "../../model/relationship-scope";
import type { GenealogyExpansion } from "../../model/workspace/graph-genealogy-scene";
import type { PersonExpansion } from "../../model/workspace/graph-person-scene";
import type { TreeOptions } from "../../model/workspace/graph-tree-scene";
import type {
  GraphWorkspaceParams,
  GraphWorkspaceView,
} from "../../model/workspace/graph-workspace-params";
import type {
  GraphNetworkPresentation,
  GraphWorkspacePresentation,
} from "../../model/workspace/graph-workspace-presentation";
import type { GraphPathOrigin } from "../../model/workspace/use-graph-workspace-state";
import type { GraphHelpTopic } from "./graph-help-panel";
import type { GraphNetworkAuxPanel } from "./graph-network-panel";
import type {
  GraphSceneSelection,
  GraphSceneValue,
  GraphSelectionTrigger,
} from "./graph-scene-context";
import type { GraphGenealogyFocusRequest } from "./graph-tree-scene-context";
import type { GraphHiddenSelection } from "./graph-tree-status";
import type { GraphToolbarGenealogy } from "./graph-workspace-toolbar";

import {
  isGraphWorkspaceNotFound,
  useGraphWorkspaceScene,
} from "../../api/use-graph-workspace-queries";
import { useRelationshipGraphLayout } from "../../api/use-relationship-graph-layout";
import { focusedElement } from "../../model/relationship-return-focus";
import { GENEALOGY_LAYOUT } from "../../model/workspace/graph-genealogy-layout";
import {
  revealGenealogyCharacter,
  toggleGenealogyBranch,
} from "../../model/workspace/graph-genealogy-navigation";
import { EMPTY_GENEALOGY_EXPANSION } from "../../model/workspace/graph-genealogy-scene";
import { NETWORK_LAYOUT } from "../../model/workspace/graph-network-layout";
import { toNetworkGroupsAvailability } from "../../model/workspace/graph-network-scope";
import {
  toGraphNetworkStats,
  toGraphNetworkStatsScope,
} from "../../model/workspace/graph-network-stats";
import { NO_DISMISSED_PERSON_HINTS } from "../../model/workspace/graph-person-hint-view";
import { EMPTY_PERSON_EXPANSION, withPersonBranch } from "../../model/workspace/graph-person-scene";
import { TREE_LAYOUT } from "../../model/workspace/graph-tree-layout";
import { TREE_SCENE } from "../../model/workspace/graph-tree-scene";
import { toGraphTreeStats } from "../../model/workspace/graph-tree-stats";
import { PERSON_LAYOUT } from "../../model/workspace/graph-workspace-layout";
import {
  countGraphNetworkFilters,
  GRAPH_WORKSPACE_RESET,
  GRAPH_WORKSPACE_VIEWS,
  toTreeOptions,
} from "../../model/workspace/graph-workspace-params";
import { buildGraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import {
  type GraphWorkspaceSceneData,
  toGraphReaderKey,
  toGraphWorkspaceSceneRequest,
} from "../../model/workspace/graph-workspace-request";
import {
  toGraphLayoutVersion,
  toGraphSceneKey,
  toRestoredGraphLayout,
  toSavedGraphPositions,
} from "../../model/workspace/graph-workspace-signature";
import { useGraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import { useRelationshipAuthoring } from "../use-relationship-authoring";
import {
  toGenealogyBranches,
  toGenealogyHiddenIds,
  toGenealogyHouseMarks,
} from "./graph-genealogy-branches";
import { GraphGuidedStart } from "./graph-guided-start";
import { GraphHelpPanel } from "./graph-help-panel";
import { GraphNetworkActiveFilters } from "./graph-network-active-filters";
import { GRAPH_NETWORK_PANEL } from "./graph-network-panel";
import { isNetworkSelectionLive } from "./graph-network-selection";
import { GraphNetworkStatsRow } from "./graph-network-stats-row";
import { GraphPathExplorer } from "./graph-path-explorer";
import { findGraphPathOrigin } from "./graph-path-origin";
import { GraphRelationshipActiveFilters } from "./graph-relationship-active-filters";
import { GraphSceneSection } from "./graph-scene-section";
import { GraphTreeActiveFilters } from "./graph-tree-active-filters";
import { GraphTreeScopeSwitch } from "./graph-tree-scope-switch";
import { GraphTreeStatsRow } from "./graph-tree-stats-row";
import { GraphWorkspaceHeader } from "./graph-workspace-header";
import { GraphWorkspaceToolbar } from "./graph-workspace-toolbar";
import { useGraphCounterText } from "./use-graph-counter-text";
import { useGraphNetworkUnfilteredScope } from "./use-graph-network-unfiltered-scope";
import {
  type GraphNetworkReturn,
  toGraphNetworkReturn,
  toNetworkFocusBucketId,
  toNetworkSceneKeys,
  useGraphNetworkLocal,
  useGraphNetworkWorkspace,
} from "./use-graph-network-workspace";
import { useGraphPersonCameraCarry } from "./use-graph-person-camera-carry";
import { useGraphPersonSkeleton } from "./use-graph-person-skeleton";
import { useWorkspaceWidthClass } from "./use-workspace-width-class";

type CreateLocalStateInput = {
  filterScopeKey: string;
  identityKey: string;
  person: PersonExpansion;
  returning: Nullable<PathReturn>;
  rootId: Nullable<string>;
  selection: GraphSceneSelection;
  view: GraphWorkspaceView;
};

type GraphBookRefresh = RetryableQuery & { isRefetching: boolean };

type GraphWorkspaceShellProps = {
  book: BookDetailsView;
  bookRefresh: GraphBookRefresh;
};

type LayoutSnapshot = {
  positions: ReadonlyMap<string, RelationshipGraphPoint>;
  viewport: CharacterGraphViewport;
};

type PanelIntent = "auto" | "closed" | "open";

type PathReturn = PathReturnFocus & {
  identityKey: string;
  scene: PathReturnScene;
  selection: GraphSceneSelection;
};

type PathReturnFocus = {
  origin: Nullable<GraphPathOrigin>;
};

type PathReturnScene =
  { kind: "network"; network: GraphNetworkReturn } | { kind: "person"; person: PersonExpansion };

type PersonPanelIntent = {
  intent: PanelIntent;
  rootId: Nullable<string>;
};

type WorkspaceLocalState = {
  branchId: Nullable<string>;
  cameraRestored: boolean;
  cameraSettled: boolean;
  filterScopeKey: string;
  focusRequest: Nullable<GraphGenealogyFocusRequest>;
  genealogy: GenealogyExpansion;
  identityKey: string;
  pendingOverwrite: Nullable<LayoutSnapshot>;
  person: PersonExpansion;
  relayout: number;
  returnFocus: Nullable<PathReturnFocus>;
  rootId: Nullable<string>;
  selection: GraphSceneSelection;
  toggledId: Nullable<string>;
  view: GraphWorkspaceView;
  viewReset: number;
};

export function GraphWorkspaceShell({ book, bookRefresh }: GraphWorkspaceShellProps) {
  const t = useTranslations("relationships.workspace");
  const bookId = book.id;
  const { actions: urlActions, params } = useGraphWorkspaceState();
  const reader = toGraphReaderKey(book);
  const sceneRequest = toGraphWorkspaceSceneRequest(params);
  const scene = useGraphWorkspaceScene({ bookId, reader, request: sceneRequest });
  const {
    element: container,
    guidedStartLayout,
    pathLayout,
    personWidthClass,
    ref: containerRef,
    widthClass,
  } = useWorkspaceWidthClass();
  const [immersive, setImmersive] = useState(false);
  const [isStartPickerFocusRequested, setIsStartPickerFocusRequested] = useState(false);
  const lastTrigger = useRef<GraphSelectionTrigger>(null);
  const focusNonce = useRef(0);
  const focusSceneStatus = useRef(false);
  const handledReturnFocus = useRef<Nullable<PathReturnFocus>>(null);
  const [pathReturn, setPathReturn] = useState<Nullable<PathReturn>>(null);
  const statusId = useId();
  const [lostSelectionCount, setLostSelectionCount] = useState(0);
  const filtersTriggerId = useId();
  const helpPanelId = useId();
  const helpTriggerId = useId();
  const branchesTriggerId = useId();
  const networkHelpTriggerId = useId();
  const [networkAux, setNetworkAux] = useState<Nullable<GraphNetworkAuxPanel>>(null);
  const scope: RelationshipScope = { bookId, kind: "book" };
  const authoring = useRelationshipAuthoring({
    bookOptions: [{ id: bookId, title: book.title }],
    scope,
  });

  const identityRequest =
    sceneRequest?.kind === "person"
      ? { ...sceneRequest, filters: { categories: params.categories, types: params.types } }
      : sceneRequest;
  const identityKey = toGraphSceneKey([
    bookId,
    reader,
    identityRequest,
    params.networkGroups,
    params.networkRoles,
  ]);
  const filterScopeKey = toGraphSceneKey([
    bookId,
    reader,
    params.view,
    params.path,
    params.characterId,
    params.depth,
  ]);
  const isPersonScene = params.view === "person" && !params.path;
  const isPersonStart = isPersonScene && params.characterId === null;
  const isTreeScene = params.view === "tree" && !params.path;
  const isGenealogyScene = isTreeScene && params.treeScope === "full";
  const isTreeStart = isTreeScene && !isGenealogyScene && params.characterId === null;
  const isBranchScene = isTreeScene && !isGenealogyScene && !isTreeStart;
  const isGuidedStart = isPersonStart || isTreeStart;
  const isStartSplit = isGuidedStart && guidedStartLayout === "split";
  const isPanelScene = isPersonScene || isTreeScene;
  const isNetworkScene = params.view === "network" && !params.path;
  const usesStatusFallback = isPanelScene || isNetworkScene;
  const hasActiveFilters = countGraphNetworkFilters(params) > 0;
  const networkUnfiltered = useGraphNetworkUnfilteredScope({
    bookId,
    isEnabled: isNetworkScene,
    reader,
  });
  const treeOptions = isTreeScene ? toTreeOptions(params.treeLinks) : TREE_SCENE.defaultOptions;
  const personCamera = useGraphPersonCameraCarry(
    toGraphSceneKey([bookId, reader, params.characterId]),
  );
  const [local, setLocal] = useState<WorkspaceLocalState>(() =>
    createLocalState({
      filterScopeKey,
      identityKey,
      person: EMPTY_PERSON_EXPANSION,
      returning: null,
      rootId: params.characterId,
      selection: null,
      view: params.view,
    }),
  );
  const carriesNetwork = isNetworkScene && local.view === "network";
  const landsOnScene = !params.path;
  const landingReturn = landsOnScene && pathReturn?.identityKey === identityKey ? pathReturn : null;
  const networkScopeKey = toGraphSceneKey([bookId, reader]);
  const networkLocal = useGraphNetworkLocal({
    carriesNetwork,
    identityKey,
    networkFocus: params.networkFocus,
    returning: landingReturn?.scene.kind === "network" ? landingReturn.scene.network : null,
    scopeKey: networkScopeKey,
    selection: local.selection,
  });
  if (networkAux !== null && params.view !== "network") setNetworkAux(null);
  if (networkAux === "help" && immersive) setNetworkAux(null);
  if (local.identityKey !== identityKey) {
    const keepsTreeSelection = isTreeScene && local.rootId === params.characterId;
    const keepsPersonContext = isPersonScene && local.filterScopeKey === filterScopeKey;
    setLocal(
      createLocalState({
        filterScopeKey,
        identityKey,
        person: keepsPersonContext ? local.person : EMPTY_PERSON_EXPANSION,
        returning: landingReturn,
        rootId: params.characterId,
        selection:
          carriesNetwork || keepsTreeSelection || keepsPersonContext ? local.selection : null,
        view: params.view,
      }),
    );
    if (landsOnScene && pathReturn !== null) setPathReturn(null);
  }
  const [isHelpPanelOpen, setIsHelpPanelOpen] = useState(false);
  if (isHelpPanelOpen && (!isPanelScene || immersive)) setIsHelpPanelOpen(false);
  const isHelpOpen = isPanelScene && isHelpPanelOpen;
  const actions = {
    ...urlActions,
    chooseCharacter: (characterId: string) => {
      focusSceneStatus.current = true;
      urlActions.chooseCharacter(characterId);
    },
    clearCharacter: () => {
      const landsOnStart =
        params.view === "person" || (params.view === "tree" && params.treeScope === "branch");
      if (landsOnStart) setIsStartPickerFocusRequested(true);
      urlActions.clearCharacter();
    },
    closePath: () => {
      focusSceneStatus.current = true;
      urlActions.closePath();
    },
    exploreFromPath: (characterId: string) => {
      focusSceneStatus.current = true;
      urlActions.exploreFromPath(characterId);
    },
    makeCenter: (characterId: string) => {
      focusSceneStatus.current = true;
      urlActions.makeCenter(characterId);
    },
    openPath: (request: Parameters<typeof urlActions.openPath>[0]) => {
      const returnScene = toPathReturnScene();
      setNetworkAux(null);
      setPathReturn(
        returnScene === null
          ? null
          : {
              identityKey,
              origin: request.origin ?? null,
              scene: returnScene,
              selection: local.selection,
            },
      );
      urlActions.openPath(request);
    },
    resetMap: () => {
      setIsHelpPanelOpen(false);
      setIsStartPickerFocusRequested(true);
      urlActions.resetMap();
    },
    setTreeScope: (scope: Parameters<typeof urlActions.setTreeScope>[0]) => {
      const selected = local.selection?.kind === "character" ? local.selection.id : null;
      urlActions.setTreeScope({
        characterId:
          scope.treeScope === "branch" ? (selected ?? scope.characterId) : scope.characterId,
        treeScope: scope.treeScope,
      });
    },
  };
  const sceneWidthClass = usesStatusFallback ? personWidthClass : widthClass;
  const [personPanel, setPersonPanel] = useState<PersonPanelIntent>(() => ({
    intent: "auto",
    rootId: params.characterId,
  }));
  if (personPanel.rootId !== params.characterId) {
    setPersonPanel({ intent: "auto", rootId: params.characterId });
  }
  const [dismissedPersonHints, setDismissedPersonHints] = useState(NO_DISMISSED_PERSON_HINTS);
  const isPersonPanelOpen =
    personPanel.intent === "open" || (personPanel.intent === "auto" && sceneWidthClass === "wide");

  const presentation =
    scene.data === undefined || params.path
      ? null
      : buildGraphWorkspacePresentation({
          data: scene.data,
          genealogy: local.genealogy,
          networkFocus: params.networkFocus,
          networkGroups: toNetworkGroupsAvailability(networkUnfiltered),
          params,
          person: local.person,
          treeOptions,
        });

  const isSceneMode = !params.path && (sceneRequest !== null || params.view === "network");
  const isUnavailable =
    isGraphWorkspaceNotFound(scene.error) ||
    (scene.isSuccess && presentation === null && !params.path);
  const isSceneError = (scene.isError && scene.data === undefined) || isUnavailable;
  const isSceneRefetchFailed = sceneRequest !== null && scene.isRefetchError && !isUnavailable;
  const refetchNotice: Nullable<RefetchErrorState> =
    bookRefresh.isRefetchError || isSceneRefetchFailed
      ? {
          isRetrying: bookRefresh.isRefetching || scene.isRefetching,
          onRetry: () =>
            retryFailedQueries(sceneRequest === null ? [bookRefresh] : [bookRefresh, scene]),
        }
      : null;
  const isStatusInline = isPanelScene && sceneRequest !== null;
  const hasStatusSummary = isStatusInline && (isPersonScene || isGenealogyScene);
  const counterText = useGraphCounterText({ personMode: params.personMode, presentation });
  const personSkeleton = useGraphPersonSkeleton({
    contextKey: toGraphSceneKey([bookId, reader, params.characterId]),
    presentation: isPersonScene ? presentation : null,
  });
  const counters = presentation?.counters ?? null;
  const personCounters = counters?.kind === "person" ? counters : null;
  const network = isNetworkScene ? (presentation?.network ?? null) : null;
  const networkFocusBucketId = toNetworkFocusBucketId(network);
  const networkStats =
    isNetworkScene && !immersive && params.networkFocus === null
      ? toGraphNetworkStats({ hasActiveFilters, isError: isSceneError, presentation })
      : null;
  const networkStatsScope = toGraphNetworkStatsScope({
    hasActiveFilters,
    notices: presentation?.notices ?? [],
  });
  const treeStats =
    isTreeScene && !isGenealogyScene && !isGuidedStart && !immersive
      ? toGraphTreeStats({ isError: isSceneError, presentation })
      : null;

  const storageKey: RelationshipGraphLayoutKey = {
    contextBookId: null,
    mode: isGenealogyScene ? "genealogy" : params.view,
    scopeId: bookId,
    scopeType: "book",
  };
  const savedLayout = useRelationshipGraphLayout(storageKey, { enabled: presentation !== null });
  const allowedIds = new Set(presentation?.positions.keys() ?? []);
  const layoutVersion = toGraphLayoutVersion({
    bookId,
    nodeIds: presentation?.genealogy?.allNodes.map((node) => node.id) ?? [...allowedIds],
    reader,
    sceneKey: toGraphSceneKey(
      toLayoutSceneParts({ identityKey, networkFocusBucketId, params, treeOptions }),
    ),
  });
  const restore = toRestoredGraphLayout({
    allowedIds,
    layout: savedLayout.layout.data ?? null,
    layoutVersion,
  });

  const selection = reconcileSelection({ network, presentation, selection: local.selection });
  const isSceneReady = presentation !== null;
  if (isPersonScene && isSceneReady && !local.cameraSettled && savedLayout.layout.isFetched) {
    setLocal((current) => ({
      ...current,
      cameraRestored: restore !== null,
      cameraSettled: true,
      selection: reconcileSelection({ network, presentation, selection: current.selection }),
    }));
  }
  const isPersonSelectionGone =
    isPersonScene &&
    isSceneReady &&
    local.cameraSettled &&
    !scene.isPlaceholderData &&
    local.selection !== null &&
    selection === null;
  if (isPersonSelectionGone) {
    setLocal((current) => ({ ...current, selection: null }));
    setLostSelectionCount((count) => count + 1);
  }

  const genealogyPresentation = presentation?.genealogy ?? null;
  const genealogyBranches =
    genealogyPresentation === null
      ? []
      : toGenealogyBranches({
          genealogy: genealogyPresentation,
          houseMarks: toGenealogyHouseMarks(genealogyPresentation),
          t,
        });
  const activeBranch = genealogyBranches.find((branch) => branch.id === local.branchId) ?? null;
  const activeBranchId = activeBranch?.id ?? null;
  const isBranchGone =
    genealogyPresentation !== null &&
    !scene.isPlaceholderData &&
    local.branchId !== null &&
    activeBranch === null;
  if (isBranchGone) {
    setLocal((current) => ({ ...current, branchId: null }));
  }

  useEffect(() => {
    if (lostSelectionCount === 0 || focusedElement() !== null) return;
    document.getElementById(statusId)?.focus();
  }, [lostSelectionCount, statusId]);

  const returnFocus = local.returnFocus;
  useEffect(() => {
    if (!isSceneReady) return;
    if (returnFocus !== null && handledReturnFocus.current !== returnFocus) {
      handledReturnFocus.current = returnFocus;
      focusSceneStatus.current = false;
      focusPathReturn({ origin: returnFocus.origin, statusId });
      return;
    }
    if (!focusSceneStatus.current) return;
    focusSceneStatus.current = false;
    document.getElementById(statusId)?.focus();
  }, [isSceneReady, identityKey, returnFocus, statusId]);
  const hasSelection = selection !== null;
  const hasPersonPanel = isPanelScene && isSceneReady && isPersonPanelOpen;
  const networkTriggerIds = {
    help: networkHelpTriggerId,
  } as const satisfies Record<GraphNetworkAuxPanel, string>;
  const openNetworkAux = isNetworkScene ? networkAux : null;
  const networkAuxTriggerId = openNetworkAux === null ? null : networkTriggerIds[openNetworkAux];

  useEffect(() => {
    const isIdle =
      !hasSelection && !hasPersonPanel && !immersive && !isHelpOpen && networkAuxTriggerId === null;
    if (isIdle) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"][data-state="open"]') !== null) return;
      if (isHelpOpen) {
        setIsHelpPanelOpen(false);
        focusNow(toHelpRestoreTarget({ helpTriggerId, statusId }));
        return;
      }
      if (networkAuxTriggerId !== null) {
        setNetworkAux(null);
        focusTrigger(document.getElementById(networkAuxTriggerId));
        return;
      }
      if (hasSelection || hasPersonPanel) {
        setLocal((current) => ({ ...current, selection: null }));
        if (isPanelScene) setPersonPanel((current) => ({ ...current, intent: "closed" }));
        focusTrigger(
          toRestoreTarget({
            fallbackId: statusId,
            trigger: hasSelection ? toTriggerElement(lastTrigger.current) : null,
            useFallback: usesStatusFallback,
          }),
        );
        return;
      }
      setImmersive(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [
    hasPersonPanel,
    hasSelection,
    helpTriggerId,
    immersive,
    isHelpOpen,
    isPanelScene,
    networkAuxTriggerId,
    statusId,
    usesStatusFallback,
  ]);

  useEffect(() => {
    if (!immersive || container === null) return;
    return makeSurroundingsInert(container);
  }, [container, immersive]);

  function toPathReturnScene(): Nullable<PathReturnScene> {
    if (isPersonScene) return { kind: "person", person: local.person };
    if (isNetworkScene) {
      return { kind: "network", network: toGraphNetworkReturn(networkLocal.state) };
    }
    return null;
  }

  function select(next: GraphSceneSelection) {
    if (next === null) {
      changeSelection(() => null);
      return;
    }
    openSelection({
      selection: next,
      trigger: local.selection === null ? document.activeElement : null,
    });
  }

  function openCharacter(characterId: string) {
    select({ id: characterId, kind: "character" });
  }

  function findInBranch(characterId: string) {
    openCharacter(characterId);
    requestCameraFocus([characterId]);
  }

  function openSelection({
    selection: next,
    trigger,
  }: {
    selection: NonNullable<GraphSceneSelection>;
    trigger: GraphSelectionTrigger;
  }) {
    if (trigger instanceof HTMLElement || typeof trigger === "function") {
      lastTrigger.current = trigger;
    }
    changeSelection(() => next);
    setIsHelpPanelOpen(false);
    setNetworkAux(null);
    if (isPanelScene) setPersonPanel((current) => ({ ...current, intent: "open" }));
  }

  function changeSelection(change: (current: GraphSceneSelection) => GraphSceneSelection) {
    setLocal((current) => ({ ...current, selection: change(current.selection) }));
  }

  function nextFocusNonce() {
    focusNonce.current += 1;
    return focusNonce.current;
  }

  function setFocusRequest(request: GraphGenealogyFocusRequest) {
    setLocal((current) => ({ ...current, focusRequest: request }));
  }

  function requestCameraFocus(ids: readonly string[]) {
    if (ids.length === 0) return;
    setFocusRequest({ ids, nonce: nextFocusNonce() });
  }

  function chooseBranch(branchId: Nullable<string>) {
    setLocal((current) => ({ ...current, branchId }));
  }

  function clearBranch() {
    chooseBranch(null);
    focusTrigger(document.getElementById(branchesTriggerId));
  }

  function frameBranch(branchId: string) {
    chooseBranch(branchId);
    requestCameraFocus(genealogyBranches.find((branch) => branch.id === branchId)?.memberIds ?? []);
  }

  function goToCharacter(characterId: string) {
    if (presentation === null || genealogyPresentation === null) return;
    if (!genealogyPresentation.allNodes.some((node) => node.id === characterId)) return;
    if (!presentation.characters.has(characterId)) {
      setLocal((current) => ({
        ...current,
        genealogy: revealGenealogyCharacter({
          expansion: current.genealogy,
          id: characterId,
          lineage: genealogyPresentation.allLineage,
        }),
        toggledId: null,
      }));
    }
    select({ id: characterId, kind: "character" });
    requestCameraFocus([characterId]);
  }

  function toggleBranch(characterId: string) {
    setLocal((current) => ({
      ...current,
      genealogy: toggleGenealogyBranch({ expansion: current.genealogy, id: characterId }),
      toggledId: characterId,
    }));
  }

  function showAllHidden() {
    setLocal((current) => ({ ...current, genealogy: EMPTY_GENEALOGY_EXPANSION, toggledId: null }));
    restoreFiltersFocus();
  }

  function closePersonPanel() {
    setLocal((current) => ({ ...current, selection: null }));
    setPersonPanel((current) => ({ ...current, intent: "closed" }));
  }

  function restoreFiltersFocus() {
    focusTrigger(document.getElementById(filtersTriggerId));
  }

  function restoreHelpFocus() {
    focusNow(toHelpRestoreTarget({ helpTriggerId, statusId }));
  }

  function toggleHelp() {
    setIsHelpPanelOpen(!isHelpOpen);
    if (isHelpOpen) restoreHelpFocus();
  }

  function restoreFocus() {
    focusTrigger(
      toRestoreTarget({
        fallbackId: statusId,
        trigger: toTriggerElement(lastTrigger.current),
        useFallback: usesStatusFallback,
      }),
    );
  }

  function saveLayout(snapshot: LayoutSnapshot, confirmed: boolean) {
    const existing = savedLayout.layout.data ?? null;
    if (!confirmed && existing !== null && existing.layoutVersion !== layoutVersion) {
      setLocal((current) => ({ ...current, pendingOverwrite: snapshot }));
      return;
    }
    setLocal((current) => ({ ...current, pendingOverwrite: null }));
    savedLayout.save.mutate(
      {
        layoutVersion,
        positions: toSavedGraphPositions({ allowedIds, positions: snapshot.positions }),
        viewport: snapshot.viewport,
      },
      {
        onError: () => toast.error(t("canvas.saveError")),
        onSuccess: () => toast.success(t("canvas.saved")),
      },
    );
  }

  function resetPersonView() {
    personCamera.drop();
    setLocal((current) => ({
      ...current,
      person: EMPTY_PERSON_EXPANSION,
      selection: null,
      viewReset: current.viewReset + 1,
    }));
    if (params.lines !== GRAPH_WORKSPACE_RESET.map.lines) {
      urlActions.setPersonLines(GRAPH_WORKSPACE_RESET.map.lines);
    }
  }

  function resetLayout() {
    const relayout = () => {
      personCamera.drop();
      setLocal((current) => ({
        ...current,
        pendingOverwrite: null,
        relayout: current.relayout + 1,
      }));
    };
    if ((savedLayout.layout.data ?? null) === null) {
      relayout();
      return;
    }
    savedLayout.remove.mutate(undefined, {
      onError: () => toast.error(t("canvas.resetError")),
      onSuccess: relayout,
    });
  }

  const networkWorkspace = useGraphNetworkWorkspace({
    auxPanel: { active: openNetworkAux, onChange: setNetworkAux, triggerIds: networkTriggerIds },
    camera: {
      focusRequest: local.focusRequest,
      nextNonce: nextFocusNonce,
      request: setFocusRequest,
    },
    fetched: isNetworkScene && scene.data?.kind === "graph" ? scene.data.graph : null,
    hasActiveFilters,
    identityKey,
    isLayoutStale: (savedLayout.layout.data ?? null) !== null && restore === null,
    isPlaceholder: scene.isPlaceholderData,
    local: networkLocal,
    network,
    params,
    presentation,
    selection: {
      live: selection,
      onChange: changeSelection,
      onOpen: openSelection,
      raw: local.selection,
    },
    statusId,
    unfiltered: networkUnfiltered,
    urlActions,
  });
  const sceneValue: Nullable<GraphSceneValue> =
    presentation === null
      ? null
      : {
          characters: presentation.characters,
          clusters: presentation.clusters,
          connections: new Map(
            presentation.connections.map((connection) => [connection.id, connection] as const),
          ),
          onAggregateOpen: (aggregateId) => select({ id: aggregateId, kind: "aggregate" }),
          onBranchToggle: (characterId) =>
            setLocal((current) => ({
              ...current,
              person: withPersonBranch({
                expansion: current.person,
                nodeId: characterId,
                state: presentation.characters.get(characterId)?.canExpand
                  ? "expanded"
                  : "collapsed",
              }),
            })),
          onCharacterOpen: openCharacter,
          onClusterOpen: networkWorkspace.onClusterOpen,
          onConnectionOpen: (connectionId) => select({ id: connectionId, kind: "connection" }),
          selection,
        };

  const toolbarGenealogy: Nullable<GraphToolbarGenealogy> =
    presentation === null || genealogyPresentation === null
      ? null
      : {
          activeBranchId,
          branches: genealogyBranches,
          branchesTriggerId,
          characters: genealogyPresentation.allNodes,
          hiddenCount: genealogyPresentation.scene.hiddenCount,
          hiddenIds: toGenealogyHiddenIds({
            genealogy: genealogyPresentation,
            isVisible: (id) => presentation.characters.has(id),
          }),
          onBranch: chooseBranch,
          onClearBranch: clearBranch,
          onFind: goToCharacter,
          onFrameBranch: frameBranch,
          onShowHidden: showAllHidden,
        };
  const restoreVersion = restore === null ? null : layoutVersion;
  const networkKeys = toNetworkSceneKeys({
    allowedIds,
    focusBucketId: networkFocusBucketId,
    identityKey,
    relayout: local.relayout,
    resetEpoch: networkLocal.state.resetEpoch,
    restoreVersion,
    scopeKey: networkScopeKey,
  });
  const layoutKey = isNetworkScene
    ? networkKeys.layoutKey
    : toGraphSceneKey([
        identityKey,
        treeOptions,
        [...allowedIds],
        local.relayout,
        restore === null ? null : layoutVersion,
      ]);
  const placementKey = isNetworkScene
    ? networkKeys.layoutKey
    : toGraphSceneKey(
        isPersonScene
          ? [identityKey, local.relayout, local.cameraRestored]
          : [
              identityKey,
              treeOptions,
              local.relayout,
              restore === null ? null : layoutVersion,
              [...local.genealogy.collapsedIds].sort(),
            ],
      );
  const sceneKey = isNetworkScene
    ? networkKeys.sceneKey
    : toGraphSceneKey(
        isPersonScene
          ? [identityKey, local.relayout, local.cameraRestored, local.viewReset]
          : [identityKey, restore === null ? null : layoutVersion],
      );
  const hiddenSelection = isTreeScene
    ? toHiddenSelection({ data: scene.data ?? null, presentation, selection: local.selection })
    : null;

  const viewSwitch = (
    <Segmented
      block={widthClass === "compact"}
      label={t("views.label")}
      onValueChange={(next) => {
        const view = GRAPH_WORKSPACE_VIEWS.find((entry) => entry === next);
        if (view !== undefined) actions.setView(view);
      }}
      options={GRAPH_WORKSPACE_VIEWS.map((view) => ({
        label: isTreeScene ? (
          <>
            <span className="@6xl/workspace:hidden">{t(`views.short.${view}`)}</span>
            <span className="hidden @6xl/workspace:inline">{t(`views.${view}`)}</span>
          </>
        ) : (
          <>
            <span className="@lg/workspace:hidden">{t(`views.short.${view}`)}</span>
            <span className="hidden @lg/workspace:inline">{t(`views.${view}`)}</span>
          </>
        ),
        value: view,
      }))}
      size="toolbar"
      tone="accent"
      value={params.view}
    />
  );
  const modeSwitch = isGenealogyScene ? (
    <div className="flex flex-wrap items-center gap-2">
      {viewSwitch}
      <GraphTreeScopeSwitch actions={actions} params={params} />
    </div>
  ) : (
    viewSwitch
  );
  const personSummaryKey =
    params.personMode === "list" ? "counters.personListSummary" : "counters.personSummary";
  const sceneSummary = isPersonScene ? (
    personCounters === null ? (
      <p aria-hidden className="text-sm text-muted-foreground">
        {t("states.loading")}
      </p>
    ) : (
      <p className="text-sm text-muted-foreground">
        {t(personSummaryKey, { nodes: personCounters.nodes })}
      </p>
    )
  ) : (
    <p aria-hidden className="text-sm text-muted-foreground">
      {counterText ?? t("states.loading")}
    </p>
  );
  const mapSearch =
    (isPersonScene || isBranchScene) && presentation !== null && presentation.rootId !== null
      ? {
          map: {
            characters: presentation.characters,
            connections: presentation.connections,
            edges: presentation.edges,
            rootId: presentation.rootId,
            selectedId: selection?.kind === "character" ? selection.id : null,
          },
          onClear: () => select(null),
          onSelect: isBranchScene ? findInBranch : openCharacter,
        }
      : null;
  const toolbar = (
    <GraphWorkspaceToolbar
      actions={actions}
      bookId={bookId}
      filtersTriggerId={filtersTriggerId}
      genealogy={isGenealogyScene ? toolbarGenealogy : null}
      immersive={immersive}
      mapSearch={mapSearch}
      network={networkWorkspace.toolbar}
      onTreeOptionsChange={actions.setTreeOptions}
      params={params}
      rootParticipant={toRootParticipant({ presentation, rootId: params.characterId })}
      treeOptions={treeOptions}
      widthClass={sceneWidthClass}
    />
  );

  return (
    <div
      className={cn(
        "@container/workspace flex flex-col gap-3",
        (isSceneMode || isStartSplit) && "graph-workspace-viewport",
        immersive && "graph-workspace-immersive overflow-y-auto bg-background p-3 sm:p-4",
      )}
      ref={containerRef}
    >
      {immersive || params.path ? null : (
        <GraphWorkspaceHeader
          book={book}
          helpPanel={
            isNetworkScene
              ? {
                  isOpen: openNetworkAux === "help",
                  onToggle: () => setNetworkAux(openNetworkAux === "help" ? null : "help"),
                  panelId: GRAPH_NETWORK_PANEL.id,
                  triggerId: networkHelpTriggerId,
                }
              : {
                  isOpen: isHelpOpen,
                  onToggle: toggleHelp,
                  panelId: helpPanelId,
                  triggerId: helpTriggerId,
                }
          }
          params={params}
        />
      )}
      <RefetchErrorBanner state={refetchNotice} />
      {params.path ? (
        <GraphPathExplorer
          actions={actions}
          book={book}
          isSplit={pathLayout === "split"}
          key={toGraphSceneKey([bookId, params.view])}
          params={params}
          reader={reader}
          relationshipActions={authoring.actions}
        />
      ) : (
        <>
          <div className={cn("flex flex-col", isPanelScene ? "gap-2" : "gap-3")}>
            {isGuidedStart ? (
              <div className="flex flex-wrap items-center gap-2">
                {viewSwitch}
                {isTreeStart ? <GraphTreeScopeSwitch actions={actions} params={params} /> : null}
                <div className="ml-auto">{toolbar}</div>
              </div>
            ) : (
              <>
                {immersive && isTreeScene ? null : hasStatusSummary ? (
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    {modeSwitch}
                    {isSceneError ? null : sceneSummary}
                  </div>
                ) : (
                  modeSwitch
                )}
                {toolbar}
              </>
            )}
            {isGuidedStart ? null : isTreeScene ? (
              <GraphTreeActiveFilters
                filtersTriggerId={filtersTriggerId}
                onChange={actions.setTreeOptions}
                onReset={actions.resetTreeLinks}
                options={treeOptions}
              />
            ) : isNetworkScene ? (
              <GraphNetworkActiveFilters
                filtersTriggerId={filtersTriggerId}
                groups={networkWorkspace.filterGroups}
                onChange={actions.setNetworkFilters}
                onReset={actions.resetNetworkFilters}
                values={{
                  categories: params.categories,
                  networkGroups: params.networkGroups,
                  networkRoles: params.networkRoles,
                  types: params.types,
                }}
              />
            ) : (
              <GraphRelationshipActiveFilters
                categories={params.categories}
                filtersTriggerId={filtersTriggerId}
                onChange={actions.setFilters}
                onReset={actions.resetFilters}
                types={params.types}
              />
            )}
            {networkStats === null ? null : <GraphNetworkStatsRow stats={networkStats} />}
            {treeStats === null ? null : <GraphTreeStatsRow stats={treeStats} />}
          </div>
          <div className={cn("flex min-h-0 flex-1 gap-3", isGuidedStart && "mt-4")}>
            <div className="flex min-w-0 flex-1 flex-col">
              {sceneRequest === null && params.view !== "network" ? (
                <GraphGuidedStart
                  book={book}
                  onChoose={actions.chooseCharacter}
                  pickerFocus={{
                    isRequested: isStartPickerFocusRequested,
                    onFocused: () => setIsStartPickerFocusRequested(false),
                  }}
                  view={params.view}
                />
              ) : (
                <GraphSceneSection
                  actions={actions}
                  book={book}
                  bookId={bookId}
                  genealogyNav={{
                    activeBranchId,
                    branches: genealogyBranches,
                    focusRequest: local.focusRequest,
                    onFrameBranch: frameBranch,
                    onGoToRelative: goToCharacter,
                    toggledId: local.toggledId,
                  }}
                  hiddenSelection={hiddenSelection}
                  immersive={immersive}
                  isError={isSceneError}
                  isNotFound={isUnavailable}
                  layout={{
                    canSave: presentation !== null && !scene.isFetching,
                    hasSaved: (savedLayout.layout.data ?? null) !== null,
                    isBusy: savedLayout.save.isPending || savedLayout.remove.isPending,
                    onReset: resetLayout,
                    onSave: (snapshot) => saveLayout(snapshot, false),
                  }}
                  layoutKey={layoutKey}
                  networkNav={networkWorkspace.nav}
                  networkStatsScope={networkStatsScope}
                  onClearSelection={() => select(null)}
                  onConfirmOverwrite={() => {
                    if (local.pendingOverwrite !== null) saveLayout(local.pendingOverwrite, true);
                  }}
                  onDismissHiddenSelection={() => {
                    select(null);
                    focusTrigger(document.getElementById(statusId));
                  }}
                  onDismissOverwrite={() =>
                    setLocal((current) => ({ ...current, pendingOverwrite: null }))
                  }
                  onResetFilters={() => {
                    actions.resetFilters();
                    restoreFiltersFocus();
                  }}
                  onResetPersonView={resetPersonView}
                  onRestoreFocus={restoreFocus}
                  onRetry={() => void scene.refetch()}
                  onRevealCharacter={goToCharacter}
                  onToggleBranch={toggleBranch}
                  onToggleImmersive={() => setImmersive((current) => !current)}
                  params={params}
                  pendingOverwrite={local.pendingOverwrite !== null}
                  personCamera={personCamera.toCarry({
                    hasSavedViewport: restore !== null,
                    sceneKey,
                  })}
                  personHints={{
                    dismissed: dismissedPersonHints,
                    onChange: setDismissedPersonHints,
                  }}
                  personPanel={
                    isPersonScene
                      ? {
                          content: isHelpOpen ? "help" : "details",
                          isOpen: isPersonPanelOpen,
                          onClose: closePersonPanel,
                        }
                      : null
                  }
                  personSkeleton={personSkeleton}
                  placementKey={placementKey}
                  presentation={presentation}
                  reader={reader}
                  relationshipActions={authoring.actions}
                  restore={restore}
                  sceneKey={sceneKey}
                  sceneValue={sceneValue}
                  selection={selection}
                  statusId={statusId}
                  statusInline={isStatusInline}
                  treePanel={
                    isTreeScene
                      ? {
                          content: isHelpOpen ? "help" : "details",
                          isOpen: isPersonPanelOpen,
                          onClose: closePersonPanel,
                        }
                      : null
                  }
                  widthClass={sceneWidthClass}
                />
              )}
            </div>
            {isPanelScene ? (
              <GraphHelpPanel
                fitsCanvas={isTreeScene || params.personMode === "map"}
                id={helpPanelId}
                onClose={() => setIsHelpPanelOpen(false)}
                onRestoreFocus={restoreHelpFocus}
                open={isHelpOpen}
                reserveColumn={isStartSplit}
                topic={toHelpTopic({ isGenealogyScene, isTreeScene })}
                widthClass={isGuidedStart && !isStartSplit ? "compact" : sceneWidthClass}
              />
            ) : null}
          </div>
        </>
      )}
      {authoring.dialogs}
    </div>
  );
}

function createLocalState({
  filterScopeKey,
  identityKey,
  person,
  returning,
  rootId,
  selection,
  view,
}: CreateLocalStateInput): WorkspaceLocalState {
  return {
    branchId: null,
    cameraRestored: false,
    cameraSettled: false,
    filterScopeKey,
    focusRequest: null,
    genealogy: EMPTY_GENEALOGY_EXPANSION,
    identityKey,
    pendingOverwrite: null,
    person: returning?.scene.kind === "person" ? returning.scene.person : person,
    relayout: 0,
    returnFocus: returning === null ? null : { origin: returning.origin },
    rootId,
    selection: returning === null ? selection : returning.selection,
    toggledId: null,
    view,
    viewReset: 0,
  };
}

function focusNow(target: Nullable<HTMLElement>): void {
  if (target !== null && target.isConnected) target.focus();
  focusTrigger(target);
}

function focusPathReturn({
  origin,
  statusId,
}: {
  origin: Nullable<GraphPathOrigin>;
  statusId: string;
}): void {
  requestAnimationFrame(() => {
    (findGraphPathOrigin(origin) ?? document.getElementById(statusId))?.focus();
  });
}

function focusTrigger(trigger: Nullable<HTMLElement>): void {
  requestAnimationFrame(() => {
    if (trigger !== null && trigger.isConnected) trigger.focus();
  });
}

function makeSurroundingsInert(element: HTMLElement): () => void {
  const inerted: HTMLElement[] = [];
  let current = element;
  while (current.parentElement !== null && current !== document.body) {
    for (const sibling of current.parentElement.children) {
      if (
        sibling !== current &&
        sibling instanceof HTMLElement &&
        sibling.tagName !== "HEADER" &&
        !sibling.inert
      ) {
        sibling.inert = true;
        inerted.push(sibling);
      }
    }
    current = current.parentElement;
  }
  return () => {
    for (const entry of inerted) entry.inert = false;
  };
}

function reconcileSelection({
  network,
  presentation,
  selection,
}: {
  network: Nullable<GraphNetworkPresentation>;
  presentation: Nullable<GraphWorkspacePresentation>;
  selection: GraphSceneSelection;
}): GraphSceneSelection {
  if (presentation === null || selection === null) return null;
  if (network !== null) return isNetworkSelectionLive({ network, selection }) ? selection : null;
  if (selection.kind === "character") {
    return presentation.characters.has(selection.id) ? selection : null;
  }
  return presentation.connections.some((connection) => connection.id === selection.id)
    ? selection
    : null;
}

function toHelpRestoreTarget({
  helpTriggerId,
  statusId,
}: {
  helpTriggerId: string;
  statusId: string;
}): Nullable<HTMLElement> {
  return toRestoreTarget({
    fallbackId: statusId,
    trigger: document.getElementById(helpTriggerId),
    useFallback: true,
  });
}

function toHelpTopic({
  isGenealogyScene,
  isTreeScene,
}: {
  isGenealogyScene: boolean;
  isTreeScene: boolean;
}): GraphHelpTopic {
  if (isGenealogyScene) return "genealogy";
  return isTreeScene ? "tree" : "person";
}

function toHiddenSelection({
  data,
  presentation,
  selection,
}: {
  data: Nullable<GraphWorkspaceSceneData>;
  presentation: Nullable<GraphWorkspacePresentation>;
  selection: GraphSceneSelection;
}): Nullable<GraphHiddenSelection> {
  if (data === null || presentation === null || selection?.kind !== "character") return null;
  if (presentation.characters.has(selection.id)) return null;
  const node = toSceneNodes(data).find((entry) => entry.id === selection.id);
  if (node === undefined) return null;
  const isCollapsed =
    presentation.genealogy?.allNodes.some((entry) => entry.id === selection.id) === true;
  return { id: node.id, name: node.displayName, reason: isCollapsed ? "collapsed" : "filtered" };
}

function toLayoutSceneParts({
  identityKey,
  networkFocusBucketId,
  params,
  treeOptions,
}: {
  identityKey: string;
  networkFocusBucketId: Nullable<string>;
  params: GraphWorkspaceParams;
  treeOptions: TreeOptions;
}): readonly unknown[] {
  if (params.path) return [identityKey, params.view, treeOptions];
  if (params.view === "person") {
    return [identityKey, params.view, treeOptions, PERSON_LAYOUT.revision];
  }
  if (params.view === "tree" && params.treeScope === "full") {
    return [identityKey, "genealogy", treeOptions, GENEALOGY_LAYOUT.revision];
  }
  if (params.view === "tree") return [identityKey, params.view, treeOptions, TREE_LAYOUT.revision];
  return [identityKey, "network", NETWORK_LAYOUT.revision, networkFocusBucketId];
}

function toRestoreTarget({
  fallbackId,
  trigger,
  useFallback,
}: {
  fallbackId: string;
  trigger: Nullable<HTMLElement>;
  useFallback: boolean;
}): Nullable<HTMLElement> {
  if (trigger !== null && trigger.isConnected) return trigger;
  return useFallback ? document.getElementById(fallbackId) : trigger;
}

function toRootParticipant({
  presentation,
  rootId,
}: {
  presentation: Nullable<GraphWorkspacePresentation>;
  rootId: Nullable<string>;
}) {
  if (rootId === null || presentation === null) return null;
  const root = presentation.characters.get(rootId)?.node;
  if (root === undefined) return null;
  return {
    avatarUrl: root.displayMedia?.urls.thumb ?? null,
    gender: root.gender,
    id: root.id,
    name: root.displayName,
  };
}

function toSceneNodes(data: GraphWorkspaceSceneData) {
  if (data.kind === "genealogy") return data.genealogy.nodes;
  return data.kind === "tree" ? data.tree.nodes : data.graph.nodes;
}

function toTriggerElement(trigger: GraphSelectionTrigger): Nullable<HTMLElement> {
  if (typeof trigger === "function") return trigger();
  return trigger instanceof HTMLElement ? trigger : null;
}
