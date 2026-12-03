"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { cn } from "@/lib/utils";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { GraphPersonFocus } from "../../model/workspace/graph-person-emphasis";
import type { GraphPersonHintDismissals } from "../../model/workspace/graph-person-hint-view";
import type {
  GraphPairEntry,
  GraphPairSemantics,
} from "../../model/workspace/graph-person-semantics";
import type { PersonSkeleton } from "../../model/workspace/graph-person-skeleton";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type { GraphWorkspaceLayoutRestore } from "../../model/workspace/graph-workspace-signature";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphGroupedConnectionsMemory } from "./graph-grouped-connections";
import type { GraphPersonNearestItem } from "./graph-person-character-details";
import type { GraphPersonCameraCarry } from "./graph-person-scene-context";
import type { GraphSceneSelection, GraphSceneValue } from "./graph-scene-context";
import type { GraphWorkspaceCanvasLayout } from "./graph-workspace-canvas-controls";
import type { GraphPersonControlsPosition, GraphPersonCover } from "./use-graph-person-camera";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { toGraphNeighborRoles } from "../../model/workspace/graph-neighbor-role";
import { toGraphPanelListTarget } from "../../model/workspace/graph-panel-list-memory";
import {
  toGraphPersonCenterRoute,
  toGraphPersonRouteSteps,
} from "../../model/workspace/graph-person-center-route";
import {
  toGraphPersonActiveFocus,
  toGraphPersonFocusView,
} from "../../model/workspace/graph-person-focus";
import {
  dismissGraphPersonHint,
  toGraphPersonHintScope,
  toGraphPersonHintView,
} from "../../model/workspace/graph-person-hint-view";
import { toGraphPersonLegendTones } from "../../model/workspace/graph-person-legend-tones";
import { toGraphPersonLineConnections } from "../../model/workspace/graph-person-line-visibility";
import { toGraphPersonHint } from "../../model/workspace/graph-person-notices";
import {
  toGraphPairEdges,
  toGraphPairEntries,
  toGraphPairSemanticsById,
} from "../../model/workspace/graph-person-semantics";
import { EMPTY_PERSON_PREDECESSORS } from "../../model/workspace/graph-person-skeleton";
import { toGraphPairStrokesById } from "../../model/workspace/graph-person-strokes";
import { isGraphWorkspaceMapChanged } from "../../model/workspace/graph-workspace-params";
import { withRestoredPositions } from "../../model/workspace/graph-workspace-signature";
import { GraphConnectionDetails } from "./graph-connection-details";
import { GraphDetailsPanel } from "./graph-details-panel";
import { GraphPanelBackButton } from "./graph-panel-back-button";
import { GraphPersonCanvasHint } from "./graph-person-canvas-hint";
import { GraphPersonCenterRoute } from "./graph-person-center-route";
import { GraphPersonCharacterDetails } from "./graph-person-character-details";
import { GraphPersonConnectionsList } from "./graph-person-connections-list";
import { GraphPersonEdgeRow } from "./graph-person-edge-row";
import { GraphPersonLegend } from "./graph-person-legend";
import { focusGraphPersonLinesControl } from "./graph-person-lines-focus";
import { GraphPersonPairHeader } from "./graph-person-pair-header";
import { GraphSceneNotices } from "./graph-scene-notices";
import { GraphWorkspaceCanvasLazy } from "./graph-workspace-canvas-lazy";
import { useCanvasFitHeight } from "./use-canvas-fit-height";
import { useGraphPanelListMemory } from "./use-graph-panel-list-memory";
import { GRAPH_PERSON_CONTROLS_COVER } from "./use-graph-person-camera";
import { useGraphPersonHover } from "./use-graph-person-hover";

const PERSON_SCENE = {
  canvas: {
    compact: "graph-person-canvas-compact",
    immersive: "graph-person-canvas-immersive",
    regular: "graph-person-canvas",
  },
  incompleteNotices: ["locked", "truncated"],
  miniMapFrom: 12,
  partialNotices: ["truncated"],
  touchRailCover: { ...GRAPH_PERSON_CONTROLS_COVER["bottom-center"], bottom: 72 },
} as const;

export type GraphPersonPanelState = {
  content: "details" | "help";
  isOpen: boolean;
  onClose: () => void;
};

type GraphPersonSceneProps = {
  actions: GraphWorkspaceState["actions"];
  bookId: string;
  immersive: boolean;
  layout: GraphWorkspaceCanvasLayout;
  layoutKey: string;
  onClearSelection: () => void;
  onConfirmOverwrite: () => void;
  onDismissOverwrite: () => void;
  onResetFilters: () => void;
  onResetPersonView: () => void;
  onRestoreFocus: () => void;
  onToggleImmersive: () => void;
  params: GraphWorkspaceParams;
  pendingOverwrite: boolean;
  personCamera: GraphPersonCameraCarry;
  personHints: GraphPersonHintDismissals;
  personPanel: GraphPersonPanelState;
  personSkeleton: Nullable<PersonSkeleton>;
  placementKey: string;
  presentation: GraphWorkspacePresentation;
  reader: GraphReaderKey;
  relationshipActions: RelationshipActions;
  restore: Nullable<GraphWorkspaceLayoutRestore>;
  rootId: string;
  sceneKey: string;
  sceneValue: GraphSceneValue;
  selection: GraphSceneSelection;
  widthClass: WorkspaceWidthClass;
};

type PersonPanelHover = {
  focus: NonNullable<GraphPersonFocus>;
  ownerId: string;
};

type PersonPanelTarget =
  null | { connectionId: string; kind: "connection" } | { id: string; kind: "character" };

export function GraphPersonScene(props: GraphPersonSceneProps) {
  const {
    actions,
    immersive,
    layout,
    layoutKey,
    onClearSelection,
    onToggleImmersive,
    params,
    personCamera,
    personPanel,
    personSkeleton,
    placementKey,
    presentation,
    restore,
    rootId,
    sceneKey,
    sceneValue,
    selection,
    widthClass,
  } = props;
  const listId = useId();
  const [isMiniMapOpen, setMiniMapOpen] = useState(true);
  const { hover, onFocusChange } = useGraphPersonHover(sceneValue.selection);
  const [panelHover, setPanelHover] = useState<Nullable<PersonPanelHover>>(null);
  const holdsHelp = personPanel.content === "help";
  const target = holdsHelp
    ? null
    : toPanelTarget({ isOpen: personPanel.isOpen, rootId, selection });
  const listOwnerId = target?.kind === "character" ? target.id : null;
  if (panelHover !== null && panelHover.ownerId !== listOwnerId) setPanelHover(null);
  const panelFocus: GraphPersonFocus =
    panelHover === null || panelHover.ownerId !== listOwnerId ? null : panelHover.focus;
  const semantics = toGraphPairSemanticsById({
    connections: presentation.connections,
    edges: presentation.edges,
  });
  const lineConnections = toGraphPersonLineConnections({
    connections: presentation.connections,
    lines: params.lines,
    skeletonPairIds: personSkeleton?.pairIds ?? new Set<string>(),
  });
  const lineIds = new Set(lineConnections.map((connection) => connection.id));
  const strokes = toGraphPairStrokesById({
    connections: presentation.connections,
    edges: presentation.edges,
  });
  const predecessorById = personSkeleton?.predecessorById ?? EMPTY_PERSON_PREDECESSORS;
  const selectionFocus =
    selection?.kind === "character" || selection?.kind === "connection" ? selection : null;
  const activeFocus = toGraphPersonActiveFocus({
    hover,
    isLive: (focus) =>
      focus.kind === "character"
        ? sceneValue.characters.has(focus.id)
        : sceneValue.connections.has(focus.id),
    panel: panelFocus,
    selection: selectionFocus,
  });
  const focusView = toGraphPersonFocusView({
    baseLineIds: lineIds,
    connections: presentation.connections,
    focus: activeFocus.focus,
    lineAnchorId: activeFocus.lineAnchorId,
    predecessorById,
    rootId,
    semantics,
  });
  const drawnStrokes = [...focusView.lineIds].flatMap((id) => {
    const stroke = strokes.get(id);
    return stroke === undefined ? [] : [stroke];
  });
  const nameOf = (id: string) => presentation.characters.get(id)?.node.displayName ?? "";
  const entries = toGraphPairEntries({ connections: presentation.connections, nameOf, rootId });
  const isCompact = widthClass === "compact";
  const controlsPosition = toControlsPosition(widthClass);
  const isMediumPanelOpen = widthClass === "medium" && (target !== null || holdsHelp);
  const hasMiniMap =
    !isCompact && !isMediumPanelOpen && presentation.characters.size >= PERSON_SCENE.miniMapFrom;

  function hoverPanel(focus: GraphPersonFocus) {
    setPanelHover(focus === null || listOwnerId === null ? null : { focus, ownerId: listOwnerId });
  }

  const panel = (
    <PersonPanel
      {...props}
      entries={entries}
      nameOf={nameOf}
      onHoverCharacter={(id) => hoverPanel(id === null ? null : { id, kind: "character" })}
      onHoverConnection={(id) => hoverPanel(id === null ? null : { id, kind: "connection" })}
      semantics={semantics}
      target={target}
    />
  );
  const isListMode = params.personMode === "list";
  const personHint = toGraphPersonHint({
    hasSelection: selectionFocus !== null,
    isDense: presentation.person?.isDense ?? false,
    lines: params.lines,
    personMode: params.personMode,
  });
  const hintScope = toGraphPersonHintScope({ bookId: props.bookId, rootId });
  const hintView = toGraphPersonHintView({
    dismissed: props.personHints.dismissed,
    hint: personHint,
    lineConnections,
    rootId,
    scope: hintScope,
  });
  const fitRef = useCanvasFitHeight(!isListMode && (immersive || !isCompact));
  const canvasSize = PERSON_SCENE.canvas[toCanvasSize({ immersive, isCompact })];
  const listNeedsFrame = entries.length > 0 || (target !== null && !isCompact);

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-3">
      <GraphSceneNotices
        empty={presentation.empty}
        notices={presentation.notices}
        onConfirmOverwrite={props.onConfirmOverwrite}
        onDismissOverwrite={props.onDismissOverwrite}
        onResetFilters={props.onResetFilters}
        pendingOverwrite={props.pendingOverwrite}
      />
      <div className="flex gap-3">
        {isListMode ? (
          <div
            className={cn("relative flex min-w-0 flex-1 flex-col", listNeedsFrame && canvasSize)}
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl">
              <GraphPersonConnectionsList
                characters={presentation.characters}
                entries={entries}
                id={listId}
                key={rootId}
                onConnectionOpen={sceneValue.onConnectionOpen}
                relationships={presentation.edges.length}
                selectedId={selection?.kind === "connection" ? selection.id : null}
                semantics={semantics}
                widthClass={widthClass}
              />
            </div>
          </div>
        ) : (
          <div
            className={cn(
              "relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-soft",
              canvasSize,
            )}
            ref={fitRef}
          >
            <div
              className="relative min-h-0 flex-1 bg-radial from-card from-35% to-secondary/70"
              data-graph-person-stage
            >
              <GraphWorkspaceCanvasLazy
                aggregates={presentation.aggregates}
                connections={presentation.connections}
                controls={{
                  immersive,
                  layout,
                  onToggleImmersive,
                  position: controlsPosition,
                  rootId,
                }}
                layoutKey={layoutKey}
                onPaneClick={onClearSelection}
                person={{
                  camera: personCamera,
                  cover: toControlsCover(controlsPosition),
                  focus: {
                    active: activeFocus.focus,
                    onFocusChange,
                    selection: selectionFocus,
                    view: focusView,
                  },
                  lineIds,
                  miniMap: hasMiniMap
                    ? {
                        isOpen: isMiniMapOpen,
                        onToggle: () => setMiniMapOpen((current) => !current),
                      }
                    : null,
                  onResetMap: isGraphWorkspaceMapChanged(params) ? actions.resetMap : null,
                  onResetView: props.onResetPersonView,
                  rootId,
                  semantics,
                  strokes,
                }}
                placementKey={placementKey}
                positions={withRestoredPositions({ positions: presentation.positions, restore })}
                sceneKey={sceneKey}
                value={sceneValue}
                viewport={restore?.viewport ?? null}
              />
              <GraphPersonCanvasHint
                hint={hintView}
                onDismiss={(hint) => {
                  focusGraphPersonLinesControl(params.lines);
                  props.personHints.onChange(
                    dismissGraphPersonHint({
                      dismissed: props.personHints.dismissed,
                      hint,
                      scope: hintScope,
                    }),
                  );
                }}
                onShowPrimaryLines={() => {
                  focusGraphPersonLinesControl("primary");
                  actions.setPersonLines("primary");
                }}
                railPosition={controlsPosition}
              />
            </div>
            <GraphPersonLegend tones={toGraphPersonLegendTones(drawnStrokes)} />
          </div>
        )}
        {isCompact ? panel : null}
        {!isCompact && target !== null ? (
          <div className="relative w-90 shrink-0">{panel}</div>
        ) : null}
      </div>
    </section>
  );
}

function CharacterPanelContent({
  actions,
  bookId,
  characterId,
  entries,
  listMemory,
  onHoverCharacter,
  onHoverConnection,
  personSkeleton,
  presentation,
  rootId,
  sceneValue,
  semantics,
}: {
  actions: GraphWorkspaceState["actions"];
  bookId: string;
  characterId: string;
  entries: readonly GraphPairEntry[];
  listMemory: GraphGroupedConnectionsMemory;
  onHoverCharacter: (characterId: Nullable<string>) => void;
  onHoverConnection: (connectionId: Nullable<string>) => void;
  personSkeleton: Nullable<PersonSkeleton>;
  presentation: GraphWorkspacePresentation;
  rootId: string;
  sceneValue: GraphSceneValue;
  semantics: ReadonlyMap<string, GraphPairSemantics>;
}) {
  const character = presentation.characters.get(characterId);
  if (character === undefined) return null;
  const routeSteps = character.isRoot
    ? null
    : toGraphPersonRouteSteps({
        characters: presentation.characters,
        connections: presentation.connections,
        edges: presentation.edges,
        links: toGraphPersonCenterRoute({
          characterId,
          connections: presentation.connections,
          predecessorById: personSkeleton?.predecessorById ?? EMPTY_PERSON_PREDECESSORS,
          rootId,
        }),
        semantics,
      });
  const openPath = () => actions.openPath({ from: rootId, origin: "details", to: characterId });
  const own = entries.filter(
    (entry) => entry.firstId === characterId || entry.secondId === characterId,
  );
  const edgeById = new Map(presentation.edges.map((edge) => [edge.id, edge] as const));
  const nearest = own.flatMap((entry): GraphPersonNearestItem[] => {
    const otherId = entry.firstId === characterId ? entry.secondId : entry.firstId;
    const other = presentation.characters.get(otherId)?.node;
    const pair = semantics.get(entry.connection.id);
    if (other === undefined || pair === undefined) return [];
    const edges = toGraphPairEdges({ connection: entry.connection, edgeById });
    return [
      {
        connectionId: entry.connection.id,
        other,
        roles: toGraphNeighborRoles({ edges, selectedId: characterId }),
        semantics: pair,
      },
    ];
  });
  const hasNoRelationships =
    presentation.empty === "noRelations" &&
    !presentation.notices.some((notice) =>
      PERSON_SCENE.incompleteNotices.some((incomplete) => incomplete === notice),
    );

  return (
    <GraphPersonCharacterDetails
      bookId={bookId}
      branch={
        character.canExpand || character.canCollapse
          ? {
              count: character.branchSize,
              expanded: character.canCollapse,
              onToggle: () => sceneValue.onBranchToggle(characterId),
            }
          : null
      }
      emptyReason={hasNoRelationships ? "noConnections" : "unavailable"}
      hop={character.hop}
      isPartial={presentation.notices.some((notice) =>
        PERSON_SCENE.partialNotices.some((partial) => partial === notice),
      )}
      isRoot={character.isRoot}
      key={characterId}
      listMemory={listMemory}
      nearest={nearest}
      node={character.node}
      onFindPath={character.isRoot || routeSteps !== null ? null : openPath}
      onHoverConnection={onHoverConnection}
      onMakeCenter={character.isRoot ? null : () => actions.makeCenter(characterId)}
      onOpenConnection={sceneValue.onConnectionOpen}
    >
      {routeSteps === null ? null : (
        <GraphPersonCenterRoute
          onFindPath={openPath}
          onHoverCharacter={onHoverCharacter}
          onOpenCharacter={sceneValue.onCharacterOpen}
          steps={routeSteps}
        />
      )}
    </GraphPersonCharacterDetails>
  );
}

function PairPanelContent({
  bookId,
  entry,
  nameOf,
  presentation,
  reader,
  relationshipActions,
  semantics,
}: {
  bookId: string;
  entry: GraphPairEntry;
  nameOf: (id: string) => string;
  presentation: GraphWorkspacePresentation;
  reader: GraphReaderKey;
  relationshipActions: RelationshipActions;
  semantics: ReadonlyMap<string, GraphPairSemantics>;
}) {
  const first = presentation.characters.get(entry.firstId)?.node;
  const second = presentation.characters.get(entry.secondId)?.node;
  const pair = semantics.get(entry.connection.id);
  if (first === undefined || second === undefined || pair === undefined) return null;
  const edgeById = new Map(presentation.edges.map((edge) => [edge.id, edge] as const));
  const edges = toGraphPairEdges({ connection: entry.connection, edgeById });

  return (
    <>
      <GraphPersonPairHeader first={first} nameOf={nameOf} second={second} semantics={pair} />
      <div className="flex shrink-0 grow flex-col gap-4">
        <GraphConnectionDetails
          actions={relationshipActions}
          contentKey={JSON.stringify([bookId, reader, entry.connection.id])}
          edges={edges}
          key={entry.connection.id}
          layout="panel"
          names={{ source: first.displayName, target: second.displayName }}
          renderEdge={(edge, index) => (
            <GraphPersonEdgeRow edge={edge} index={index} nameOf={nameOf} />
          )}
          scope={{ bookId, kind: "book" }}
        />
      </div>
    </>
  );
}

function PersonPanel({
  actions,
  bookId,
  entries,
  nameOf,
  onHoverCharacter,
  onHoverConnection,
  onRestoreFocus,
  personPanel,
  personSkeleton,
  presentation,
  reader,
  relationshipActions,
  rootId,
  sceneValue,
  selection,
  semantics,
  target,
  widthClass,
}: GraphPersonSceneProps & {
  entries: readonly GraphPairEntry[];
  nameOf: (id: string) => string;
  onHoverCharacter: (characterId: Nullable<string>) => void;
  onHoverConnection: (connectionId: Nullable<string>) => void;
  semantics: ReadonlyMap<string, GraphPairSemantics>;
  target: PersonPanelTarget;
}) {
  const t = useTranslations("relationships.workspace");
  const character =
    target?.kind === "character" ? presentation.characters.get(target.id) : undefined;
  const pairEntry =
    target?.kind === "connection"
      ? entries.find((entry) => entry.connection.id === target.connectionId)
      : undefined;
  const listMemory = useGraphPanelListMemory({
    onOpenCharacter: sceneValue.onCharacterOpen,
    scope: JSON.stringify(["person", reader]),
    target: toGraphPanelListTarget({
      characterId: character?.node.id,
      connectionId: pairEntry?.connection.id,
    }),
  });
  const backCharacter =
    listMemory.backId === null ? undefined : presentation.characters.get(listMemory.backId);
  const title =
    pairEntry === undefined
      ? (character?.node.displayName ?? t("panel.title"))
      : t("panel.connection.title", {
          source: nameOf(pairEntry.firstId),
          target: nameOf(pairEntry.secondId),
        });

  return (
    <GraphDetailsPanel
      appearance="person"
      autoFocus={selection !== null}
      heading={t(`panel.person.heading.${pairEntry === undefined ? "character" : "connection"}`)}
      mediumPlacement="column"
      onClose={personPanel.onClose}
      onRestoreFocus={onRestoreFocus}
      open={character !== undefined || pairEntry !== undefined}
      title={title}
      widthClass={widthClass}
    >
      {character === undefined ? null : (
        <CharacterPanelContent
          actions={actions}
          bookId={bookId}
          characterId={character.node.id}
          entries={entries}
          listMemory={listMemory.list}
          onHoverCharacter={onHoverCharacter}
          onHoverConnection={onHoverConnection}
          personSkeleton={personSkeleton}
          presentation={presentation}
          rootId={rootId}
          sceneValue={sceneValue}
          semantics={semantics}
        />
      )}
      {pairEntry === undefined || backCharacter === undefined ? null : (
        <GraphPanelBackButton name={backCharacter.node.displayName} onBack={listMemory.goBack} />
      )}
      {pairEntry === undefined ? null : (
        <PairPanelContent
          bookId={bookId}
          entry={pairEntry}
          nameOf={nameOf}
          presentation={presentation}
          reader={reader}
          relationshipActions={relationshipActions}
          semantics={semantics}
        />
      )}
    </GraphDetailsPanel>
  );
}

function toCanvasSize({
  immersive,
  isCompact,
}: {
  immersive: boolean;
  isCompact: boolean;
}): keyof typeof PERSON_SCENE.canvas {
  if (isCompact) return "compact";
  return immersive ? "immersive" : "regular";
}

function toControlsCover(position: GraphPersonControlsPosition): GraphPersonCover {
  return position === "bottom-center"
    ? PERSON_SCENE.touchRailCover
    : GRAPH_PERSON_CONTROLS_COVER[position];
}

function toControlsPosition(widthClass: WorkspaceWidthClass): GraphPersonControlsPosition {
  return widthClass === "compact" ? "bottom-center" : "top-right";
}

function toPanelTarget({
  isOpen,
  rootId,
  selection,
}: {
  isOpen: boolean;
  rootId: string;
  selection: GraphSceneSelection;
}): PersonPanelTarget {
  if (selection?.kind === "connection") return { connectionId: selection.id, kind: "connection" };
  if (selection?.kind === "character") return { id: selection.id, kind: "character" };
  return isOpen ? { id: rootId, kind: "character" } : null;
}
