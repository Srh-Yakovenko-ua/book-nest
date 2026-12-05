"use client";

import type { BookDetailsView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { GraphNetworkStatsScope } from "../../model/workspace/graph-network-stats";
import type { GraphPersonHintDismissals } from "../../model/workspace/graph-person-hint-view";
import type { PersonSkeleton } from "../../model/workspace/graph-person-skeleton";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type { GraphWorkspaceLayoutRestore } from "../../model/workspace/graph-workspace-signature";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphGenealogyBranch } from "./graph-genealogy-branches";
import type { GraphNetworkNavigation } from "./graph-network-scene";
import type { GraphPersonPanelState } from "./graph-person-scene";
import type { GraphPersonCameraCarry } from "./graph-person-scene-context";
import type { GraphSceneSelection, GraphSceneValue } from "./graph-scene-context";
import type { GraphTreePanelState } from "./graph-tree-scene";
import type { GraphGenealogyFocusRequest } from "./graph-tree-scene-context";
import type { GraphHiddenSelection } from "./graph-tree-status";
import type { GraphWorkspaceCanvasLayout } from "./graph-workspace-canvas-controls";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { GraphGenealogyScene } from "./graph-genealogy-scene";
import { GraphNetworkErrorState } from "./graph-network-empty-state";
import { GraphNetworkScene } from "./graph-network-scene";
import { GraphPersonScene } from "./graph-person-scene";
import { GraphTreeScene } from "./graph-tree-scene";
import { GraphWorkspaceMessage } from "./graph-workspace-message";
import { useGraphCounterText } from "./use-graph-counter-text";

export type GraphGenealogyNavigation = {
  activeBranchId: Nullable<string>;
  branches: readonly GraphGenealogyBranch[];
  focusRequest: Nullable<GraphGenealogyFocusRequest>;
  onFrameBranch: (branchId: string) => void;
  onGoToRelative: (characterId: string) => void;
  toggledId: Nullable<string>;
};

type GraphSceneSectionProps = {
  actions: GraphWorkspaceState["actions"];
  book: BookDetailsView;
  bookId: string;
  genealogyNav: GraphGenealogyNavigation;
  hiddenSelection: Nullable<GraphHiddenSelection>;
  immersive: boolean;
  isError: boolean;
  isNotFound: boolean;
  layout: GraphWorkspaceCanvasLayout;
  layoutKey: string;
  networkNav: Nullable<GraphNetworkNavigation>;
  networkStatsScope: GraphNetworkStatsScope;
  onClearSelection: () => void;
  onConfirmOverwrite: () => void;
  onDismissHiddenSelection: () => void;
  onDismissOverwrite: () => void;
  onResetFilters: () => void;
  onResetPersonView: () => void;
  onRestoreFocus: () => void;
  onRetry: () => void;
  onRevealCharacter: (characterId: string) => void;
  onToggleBranch: (characterId: string) => void;
  onToggleImmersive: () => void;
  params: GraphWorkspaceParams;
  pendingOverwrite: boolean;
  personCamera: GraphPersonCameraCarry;
  personHints: GraphPersonHintDismissals;
  personPanel: Nullable<GraphPersonPanelState>;
  personSkeleton: Nullable<PersonSkeleton>;
  placementKey: string;
  presentation: Nullable<GraphWorkspacePresentation>;
  reader: GraphReaderKey;
  relationshipActions: RelationshipActions;
  restore: Nullable<GraphWorkspaceLayoutRestore>;
  sceneKey: string;
  sceneValue: Nullable<GraphSceneValue>;
  selection: GraphSceneSelection;
  statusId: string;
  statusInline: boolean;
  treePanel: Nullable<GraphTreePanelState>;
  widthClass: WorkspaceWidthClass;
};

const NETWORK_STATUS_OVERLAY =
  "pointer-events-none absolute top-2 right-2 left-2 z-10 w-fit rounded-md border border-border bg-background px-3 py-1.5 opacity-0 shadow-soft focus-visible:opacity-100";

export function GraphSceneSection(props: GraphSceneSectionProps) {
  const t = useTranslations("relationships.workspace");
  const counterText = useGraphCounterText({
    personMode: props.params.personMode,
    presentation: props.presentation,
  });
  const announcement = props.isError ? "" : (counterText ?? t("states.loading"));
  const isHidden = announcement === "" || props.statusInline;
  const isNetwork = props.params.view === "network";
  const status = (
    <p
      aria-live="polite"
      className={cn(
        "rounded-sm pb-2 text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        isNetwork && !isHidden ? NETWORK_STATUS_OVERLAY : isHidden && "sr-only",
      )}
      id={props.statusId}
      tabIndex={-1}
    >
      {announcement}
    </p>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {isNetwork ? <div className="relative">{status}</div> : status}
      <SceneContent {...props} />
    </div>
  );
}

function SceneContent(props: GraphSceneSectionProps) {
  const t = useTranslations("relationships.workspace");
  const { actions, isError, isNotFound, params, presentation, sceneValue } = props;

  if (isError && params.view === "network") {
    return <GraphNetworkErrorState onRetry={props.onRetry} />;
  }

  if (isError) {
    return isNotFound ? (
      <GraphWorkspaceMessage
        action={{ label: t("states.unavailableCharacter.action"), onClick: actions.clearCharacter }}
        description={t("states.unavailableCharacter.description")}
        title={t("states.unavailableCharacter.title")}
      />
    ) : (
      <GraphWorkspaceMessage
        action={{ label: t("states.error.retry"), onClick: props.onRetry }}
        description={t("states.error.description")}
        title={t("states.error.title")}
      />
    );
  }

  if (presentation === null || sceneValue === null) {
    return (
      <div aria-busy className="flex min-h-80 flex-1 flex-col">
        <Skeleton className="w-full flex-1 rounded-2xl" />
      </div>
    );
  }

  if (props.personPanel !== null && presentation.rootId !== null) {
    return (
      <GraphPersonScene
        {...props}
        personPanel={props.personPanel}
        presentation={presentation}
        rootId={presentation.rootId}
        sceneValue={sceneValue}
      />
    );
  }

  if (props.treePanel !== null && presentation.genealogy !== null) {
    return (
      <GraphGenealogyScene
        {...props}
        focusId={props.params.characterId}
        genealogy={presentation.genealogy}
        presentation={presentation}
        sceneValue={sceneValue}
        treePanel={props.treePanel}
      />
    );
  }

  if (props.treePanel !== null && presentation.tree !== null && presentation.rootId !== null) {
    return (
      <GraphTreeScene
        {...props}
        focusRequest={props.genealogyNav.focusRequest}
        presentation={presentation}
        rootId={presentation.rootId}
        sceneValue={sceneValue}
        tree={presentation.tree}
        treePanel={props.treePanel}
      />
    );
  }

  if (props.networkNav !== null && presentation.network !== null) {
    return (
      <GraphNetworkScene
        {...props}
        network={presentation.network}
        networkNav={props.networkNav}
        presentation={presentation}
        sceneValue={sceneValue}
      />
    );
  }

  return null;
}
