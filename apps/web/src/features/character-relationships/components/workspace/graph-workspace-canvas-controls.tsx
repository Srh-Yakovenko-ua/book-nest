"use client";

import type { CharacterGraphViewport, Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { Panel, useNodesInitialized, useReactFlow, useStore, useStoreApi } from "@xyflow/react";
import {
  List,
  ListRestart,
  LocateFixed,
  MapIcon,
  Maximize2,
  Minimize2,
  RefreshCcw,
  RotateCcw,
  Save,
  Scan,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useFormatter, useTranslations } from "next-intl";
import { use, useEffect, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import type { RelationshipGraphPoint } from "../../model/relationship-graph-layout";
import type { GraphCameraState } from "./graph-camera-state-context";
import type { GraphSceneFlowEdge, GraphSceneFlowNode } from "./graph-scene-context";
import type { GraphPersonControlsPosition } from "./use-graph-person-camera";

import { GENEALOGY_CAMERA } from "../../model/workspace/graph-genealogy-camera";
import { GraphCameraStateContext } from "./graph-camera-state-context";
import { GraphConnectionsListDialog } from "./graph-connections-list";
import { GraphNetworkSceneContext } from "./graph-network-scene-context";
import { GraphPersonSceneContext } from "./graph-person-scene-context";
import { GraphTreeSceneContext } from "./graph-tree-scene-context";
import { toGraphNetworkCover, useGraphNetworkCamera } from "./use-graph-network-camera";
import { GRAPH_PERSON_CONTROLS_COVER, useGraphPersonCamera } from "./use-graph-person-camera";
import { useGraphTreeCamera } from "./use-graph-tree-camera";

const CANVAS_CONTROLS = {
  compactBelow: { horizontal: 440, vertical: 520 },
  durationMs: 250,
  extraControl: 48,
  fitMaxZoom: 1,
  fitPadding: 0.2,
  hiddenZoomPercent: 0,
  personButton: {
    regular:
      "relative after:absolute after:-inset-1 after:rounded-lg aria-pressed:bg-primary/10 aria-pressed:text-primary",
    touch: "size-11 aria-pressed:bg-primary/10 aria-pressed:text-primary",
  },
  personPanel: {
    horizontal:
      "flex items-center justify-center gap-0.5 rounded-2xl border border-border bg-card/90 p-1 shadow-soft backdrop-blur-sm",
    vertical:
      "flex flex-col items-center gap-1 rounded-2xl border border-border bg-card/90 p-1 shadow-soft backdrop-blur-sm",
  },
  personRail: {
    button: { regular: 36, touch: 44 },
    frame: 40,
    gap: { horizontal: 2, vertical: 4 },
    primaryButtons: 5,
    readout: { horizontal: 0, vertical: 20 },
    separator: { horizontal: 1, vertical: 5 },
  },
  personSeparator: {
    horizontal: "h-6 w-px bg-border",
    vertical: "my-0.5 h-px w-6 bg-border",
  },
  reducedDurationMs: 0,
  zoomReadout: {
    base: "flex shrink-0 items-center justify-center text-xs font-medium whitespace-nowrap text-muted-foreground tabular-nums select-none",
    horizontal:
      "absolute bottom-full left-1 mb-1.5 h-6 rounded-full border border-border bg-card/90 px-2 shadow-soft backdrop-blur-sm",
    vertical: "h-5 w-9",
  },
} as const;

export type GraphWorkspaceCanvasControlsProps = {
  immersive: boolean;
  layout: Nullable<GraphWorkspaceCanvasLayout>;
  onToggleImmersive: () => void;
  position: GraphPersonControlsPosition;
  rootId: Nullable<string>;
  sceneKey: string;
  viewport: Nullable<CharacterGraphViewport>;
};

export type GraphWorkspaceCanvasLayout = {
  canSave: boolean;
  hasSaved: boolean;
  isBusy: boolean;
  onReset: () => void;
  onSave: (snapshot: {
    positions: ReadonlyMap<string, RelationshipGraphPoint>;
    viewport: CharacterGraphViewport;
  }) => void;
};

type RailButtonSize = keyof typeof CANVAS_CONTROLS.personButton;

type RailOrientation = keyof typeof CANVAS_CONTROLS.personPanel;

type RailOverflow = "all" | "none" | "secondary";

type RailPlacement = { side: "left" | "top"; size: RailButtonSize };

export function GraphWorkspaceCanvasControls({
  immersive,
  layout,
  onToggleImmersive,
  position,
  rootId,
  sceneKey,
  viewport,
}: GraphWorkspaceCanvasControlsProps) {
  const t = useTranslations("relationships.workspace.canvas");
  const tNetwork = useTranslations("relationships.workspace.network.controls");
  const format = useFormatter();
  const flow = useReactFlow<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const store = useStoreApi<GraphSceneFlowNode, GraphSceneFlowEdge>();
  const initialized = useNodesInitialized();
  const prefersReducedMotion = useReducedMotion();
  const fittedScene = useRef<Nullable<string>>(null);
  const camera = useGraphPersonCamera();
  const networkCamera = useGraphNetworkCamera();
  const treeCamera = useGraphTreeCamera();
  const personScene = use(GraphPersonSceneContext);
  const treeScene = use(GraphTreeSceneContext);
  const networkScene = use(GraphNetworkSceneContext);
  const cameraStateRef = use(GraphCameraStateContext);
  const paneWidth = useStore((state) => state.width);
  const paneHeight = useStore((state) => state.height);
  const isPersonOnly = personScene !== null && treeScene === null && networkScene === null;
  const zoomPercent = useStore((state) =>
    isPersonOnly ? Math.round(state.transform[2] * 100) : CANVAS_CONTROLS.hiddenZoomPercent,
  );
  const personCover =
    treeScene?.cover ??
    personScene?.cover ??
    networkScene?.cover ??
    GRAPH_PERSON_CONTROLS_COVER[position];
  const miniMap = treeScene?.miniMap ?? personScene?.miniMap ?? networkScene?.miniMap ?? null;
  const resetMap = networkScene?.onResetMap ?? personScene?.onResetMap ?? null;
  const connectionsList = networkScene?.connectionsList ?? null;
  const [isListOpen, setListOpen] = useState(false);
  if (connectionsList === null && isListOpen) setListOpen(false);
  const listTrigger = useRef<HTMLButtonElement>(null);
  const duration = prefersReducedMotion
    ? CANVAS_CONTROLS.reducedDurationMs
    : CANVAS_CONTROLS.durationMs;

  function setCameraMode(mode: GraphCameraState["mode"]) {
    if (cameraStateRef !== null) cameraStateRef.current = { ...cameraStateRef.current, mode };
  }

  useEffect(() => {
    if (!initialized || fittedScene.current === sceneKey) return;
    if (networkScene !== null && !store.getState().nodesInitialized) return;
    fittedScene.current = sceneKey;
    if (cameraStateRef !== null) cameraStateRef.current = { mode: "manual", target: null };
    const carried = personScene === null ? null : personScene.camera.readCarried();
    if (personScene !== null && carried !== null && rootId !== null) {
      camera.resume({ cover: personCover, labels: personScene.labels, rootId, viewport: carried });
      return;
    }
    if (viewport !== null && networkScene !== null) {
      const refitted = networkCamera.keepInView({
        cover: toGraphNetworkCover(networkScene),
        viewport,
      });
      if (refitted !== null) {
        networkScene.onCameraChange(refitted);
        return;
      }
      void flow.setViewport(viewport);
      return;
    }
    if (viewport !== null) {
      void flow.setViewport(viewport);
      return;
    }
    if (treeScene !== null && treeScene.genealogy !== null) {
      if (rootId === null) {
        treeCamera.fitAll({ cover: personCover, duration: 0 });
        if (cameraStateRef !== null)
          cameraStateRef.current = { ...cameraStateRef.current, mode: "auto" };
        return;
      }
      treeCamera.centerAt({ cover: personCover, id: rootId, zoom: GENEALOGY_CAMERA.initialZoom });
      return;
    }
    if (networkScene !== null) {
      const started = networkCamera.start(toGraphNetworkCover(networkScene));
      if (started === null) return;
      if (cameraStateRef !== null) cameraStateRef.current = { mode: "auto", target: null };
      networkScene.onCameraChange(started);
      return;
    }
    if (rootId === null) {
      void flow.fitView({
        maxZoom: CANVAS_CONTROLS.fitMaxZoom,
        padding: CANVAS_CONTROLS.fitPadding,
      });
      return;
    }
    if (treeScene !== null) {
      treeCamera.initialize({
        cover: personCover,
        duration: 0,
        focusIds: treeScene.focusIds,
        rootId,
      });
      return;
    }
    camera.initialize(personCover);
  }, [
    camera,
    cameraStateRef,
    flow,
    initialized,
    networkCamera,
    networkScene,
    personCover,
    personScene,
    rootId,
    sceneKey,
    store,
    treeCamera,
    treeScene,
    viewport,
  ]);

  function fitAll() {
    if (networkScene !== null) {
      camera.fitAll({ cover: toGraphNetworkCover(networkScene), duration });
      setCameraMode("manual");
      return;
    }
    if (treeScene !== null) {
      treeCamera.fitAll({ cover: personCover, duration });
      setCameraMode("auto");
      return;
    }
    if (personScene !== null) {
      camera.fitMap({ cover: personCover, duration, labels: personScene.labels });
      return;
    }
    camera.fitAll({ cover: personCover, duration });
  }

  function resetPersonView() {
    if (personScene === null) return;
    setCameraMode("manual");
    personScene.onResetView();
  }

  function zoomBy(direction: "in" | "out") {
    if (cameraStateRef !== null) cameraStateRef.current = { mode: "manual", target: null };
    void (direction === "in" ? flow.zoomIn({ duration }) : flow.zoomOut({ duration }));
  }

  function centerRoot() {
    if (rootId === null) return;
    setCameraMode("manual");
    if (treeScene === null) {
      camera.center({ cover: personCover, duration, id: rootId });
      return;
    }
    if (treeScene.genealogy !== null) {
      treeCamera.center({ cover: personCover, duration, rootId });
      return;
    }
    treeCamera.initialize({ cover: personCover, duration, focusIds: treeScene.focusIds, rootId });
  }

  function saveLayout() {
    if (layout === null) return;
    layout.onSave({
      positions: new Map(flow.getNodes().map((node) => [node.id, node.position] as const)),
      viewport: flow.getViewport(),
    });
  }

  function focusTarget() {
    if (networkScene === null) {
      centerRoot();
      return;
    }
    networkScene.onFocusSelected?.();
  }

  const orientation = position === "bottom-center" ? "horizontal" : "vertical";
  const buttonSize: RailButtonSize =
    isPersonOnly && orientation === "horizontal" ? "touch" : "regular";
  const tooltipSide = orientation === "horizontal" ? "top" : "left";
  const placement: RailPlacement = { side: tooltipSide, size: buttonSize };
  const resetMapLabel = isPersonOnly ? t("resetAll") : tNetwork("resetMap");
  const zoomLabel = format.number(zoomPercent / 100, { style: "percent" });
  const zoomHint = (action: string) =>
    isPersonOnly ? t("zoomHint", { action, percent: zoomLabel }) : undefined;
  const overflow = isPersonOnly
    ? toPersonRailOverflow({
        buttonSize,
        hasLayout: layout !== null,
        orientation,
        paneSize: orientation === "vertical" ? paneHeight : paneWidth,
        secondaryButtons:
          (miniMap === null ? 0 : 1) + (layout === null ? 0 : 2) + 1 + (resetMap === null ? 0 : 1),
      })
    : toRailOverflow({
        canCompact: treeScene !== null || networkScene !== null,
        extraHeight: toExtraHeight([resetMap, connectionsList]),
        orientation,
        paneHeight,
        paneWidth,
      });
  const isCompact = overflow === "all";
  const isBranchTree = treeScene !== null && treeScene.genealogy === null;
  const hasFocusOnRail = !isCompact || isBranchTree;
  const hasSecondaryOnRail = overflow === "none";
  const focusLabel =
    networkScene === null
      ? t(treeScene !== null && treeScene.genealogy !== null ? "focusSelected" : "center")
      : tNetwork("focusSelection");
  const canFocus = networkScene === null ? rootId !== null : networkScene.onFocusSelected !== null;
  const resetLabel = layout === null ? "" : t(layout.hasSaved ? "reset" : "relayout");
  return (
    <Panel className={CANVAS_CONTROLS.personPanel[orientation]} position={position}>
      <PersonControl
        hint={zoomHint(t("zoomIn"))}
        label={t("zoomIn")}
        onClick={() => zoomBy("in")}
        placement={placement}
      >
        <ZoomIn aria-hidden />
      </PersonControl>
      {isPersonOnly ? (
        <p
          className={cn(CANVAS_CONTROLS.zoomReadout.base, CANVAS_CONTROLS.zoomReadout[orientation])}
          data-graph-person-overlay={orientation === "horizontal" ? true : undefined}
        >
          <span className="sr-only">{t("zoomLevel", { percent: zoomLabel })}</span>
          <span aria-hidden>{zoomLabel}</span>
        </p>
      ) : null}
      <PersonControl
        hint={zoomHint(t("zoomOut"))}
        label={t("zoomOut")}
        onClick={() => zoomBy("out")}
        placement={placement}
      >
        <ZoomOut aria-hidden />
      </PersonControl>
      <PersonControl label={t("fit")} onClick={fitAll} placement={placement}>
        <Scan aria-hidden />
      </PersonControl>
      {hasFocusOnRail ? (
        <PersonControl
          disabled={!canFocus}
          label={focusLabel}
          onClick={focusTarget}
          placement={placement}
        >
          <LocateFixed aria-hidden />
        </PersonControl>
      ) : null}
      <PersonControl
        label={t(immersive ? "exitFullscreen" : "enterFullscreen")}
        onClick={onToggleImmersive}
        placement={placement}
      >
        {immersive ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
      </PersonControl>
      {hasSecondaryOnRail ? (
        <>
          {miniMap === null ? null : (
            <PersonControl
              label={t("miniMap.toggle")}
              onClick={miniMap.onToggle}
              placement={placement}
              pressed={miniMap.isOpen}
            >
              <MapIcon aria-hidden />
            </PersonControl>
          )}
          {connectionsList === null ? null : (
            <PersonControl
              label={tNetwork("openList")}
              onClick={() => setListOpen(true)}
              placement={placement}
              ref={listTrigger}
            >
              <List aria-hidden />
            </PersonControl>
          )}
          {layout === null ? null : (
            <>
              <span aria-hidden className={CANVAS_CONTROLS.personSeparator[orientation]} />
              <PersonControl
                disabled={!layout.canSave || layout.isBusy}
                label={t("save")}
                onClick={saveLayout}
                placement={placement}
              >
                <Save aria-hidden />
              </PersonControl>
              <PersonControl
                disabled={layout.isBusy}
                label={resetLabel}
                onClick={layout.onReset}
                placement={placement}
              >
                <RotateCcw aria-hidden />
              </PersonControl>
            </>
          )}
          {isPersonOnly ? (
            <PersonControl label={t("resetView")} onClick={resetPersonView} placement={placement}>
              <RefreshCcw aria-hidden />
            </PersonControl>
          ) : null}
          {resetMap === null ? null : (
            <PersonControl label={resetMapLabel} onClick={resetMap} placement={placement}>
              <ListRestart aria-hidden />
            </PersonControl>
          )}
        </>
      ) : (
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  aria-label={t("more")}
                  className={CANVAS_CONTROLS.personButton[buttonSize]}
                  ref={listTrigger}
                  size="icon-lg"
                  type="button"
                  variant="ghost"
                >
                  <UiIcon name="more" size={18} />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side={tooltipSide}>{t("more")}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="w-max" side={tooltipSide}>
            {hasFocusOnRail ? null : (
              <DropdownMenuItem disabled={!canFocus} onSelect={focusTarget}>
                <LocateFixed aria-hidden />
                {focusLabel}
              </DropdownMenuItem>
            )}
            {miniMap === null ? null : (
              <DropdownMenuItem onSelect={miniMap.onToggle}>
                <MapIcon aria-hidden />
                {t(miniMap.isOpen ? "miniMap.hide" : "miniMap.show")}
              </DropdownMenuItem>
            )}
            {connectionsList === null ? null : (
              <DropdownMenuItem onSelect={() => setListOpen(true)}>
                <List aria-hidden />
                {tNetwork("openList")}
              </DropdownMenuItem>
            )}
            {layout === null ? null : (
              <>
                {!hasFocusOnRail || miniMap !== null || connectionsList !== null ? (
                  <DropdownMenuSeparator />
                ) : null}
                <DropdownMenuItem disabled={!layout.canSave || layout.isBusy} onSelect={saveLayout}>
                  <Save aria-hidden />
                  {t("save")}
                </DropdownMenuItem>
                <DropdownMenuItem disabled={layout.isBusy} onSelect={layout.onReset}>
                  <RotateCcw aria-hidden />
                  {resetLabel}
                </DropdownMenuItem>
              </>
            )}
            {isPersonOnly ? (
              <DropdownMenuItem onSelect={resetPersonView}>
                <RefreshCcw aria-hidden />
                {t("resetView")}
              </DropdownMenuItem>
            ) : null}
            {resetMap === null ? null : (
              <DropdownMenuItem onSelect={resetMap}>
                <ListRestart aria-hidden />
                {resetMapLabel}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {networkScene === null || connectionsList === null ? null : (
        <GraphConnectionsListDialog
          fallbackFocusId={networkScene.statusId}
          list={connectionsList}
          onOpenChange={setListOpen}
          open={isListOpen}
          returnFocus={listTrigger}
        />
      )}
    </Panel>
  );
}

function PersonControl({
  children,
  disabled = false,
  hint,
  label,
  onClick,
  placement,
  pressed,
  ref,
}: {
  children: ReactNode;
  disabled?: boolean;
  hint?: string;
  label: string;
  onClick: () => void;
  placement: RailPlacement;
  pressed?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={label}
          aria-pressed={pressed}
          className={CANVAS_CONTROLS.personButton[placement.size]}
          disabled={disabled}
          onClick={onClick}
          ref={ref}
          size="icon-lg"
          type="button"
          variant="ghost"
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent className="tabular-nums" side={placement.side}>
        {hint ?? label}
      </TooltipContent>
    </Tooltip>
  );
}

function toExtraHeight(extraControls: readonly Nullable<object>[]): number {
  return extraControls.filter((control) => control !== null).length * CANVAS_CONTROLS.extraControl;
}

function toPersonRailLength({
  buttons,
  buttonSize,
  hasSeparator,
  orientation,
}: {
  buttons: number;
  buttonSize: RailButtonSize;
  hasSeparator: boolean;
  orientation: RailOrientation;
}): number {
  const { button, frame, gap, readout, separator } = CANVAS_CONTROLS.personRail;
  const items = buttons + (hasSeparator ? 1 : 0) + (readout[orientation] > 0 ? 1 : 0);
  return (
    frame +
    buttons * button[buttonSize] +
    readout[orientation] +
    (items - 1) * gap[orientation] +
    (hasSeparator ? separator[orientation] : 0)
  );
}

function toPersonRailOverflow({
  buttonSize,
  hasLayout,
  orientation,
  paneSize,
  secondaryButtons,
}: {
  buttonSize: RailButtonSize;
  hasLayout: boolean;
  orientation: RailOrientation;
  paneSize: number;
  secondaryButtons: number;
}): RailOverflow {
  const { primaryButtons } = CANVAS_CONTROLS.personRail;
  const fullRail = toPersonRailLength({
    buttons: primaryButtons + secondaryButtons,
    buttonSize,
    hasSeparator: hasLayout,
    orientation,
  });
  if (paneSize >= fullRail) return "none";
  const foldedRail = toPersonRailLength({
    buttons: primaryButtons + 1,
    buttonSize,
    hasSeparator: false,
    orientation,
  });
  return paneSize >= foldedRail ? "secondary" : "all";
}

function toRailOverflow({
  canCompact,
  extraHeight,
  orientation,
  paneHeight,
  paneWidth,
}: {
  canCompact: boolean;
  extraHeight: number;
  orientation: RailOrientation;
  paneHeight: number;
  paneWidth: number;
}): RailOverflow {
  if (!canCompact) return "none";
  const { compactBelow } = CANVAS_CONTROLS;
  const isTight =
    orientation === "vertical"
      ? paneHeight < compactBelow.vertical + extraHeight
      : paneWidth < compactBelow.horizontal;
  return isTight ? "all" : "none";
}
