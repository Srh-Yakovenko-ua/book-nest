"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { assertNever } from "@/lib/assert-never";

import type { NetworkIndex } from "../../model/workspace/graph-network-index";
import type { NetworkGrouping } from "../../model/workspace/graph-workspace-params";
import type { GraphNetworkPanelContentProps } from "./graph-network-panel-content";
import type { GraphNetworkPanelTarget } from "./graph-network-panel-target";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { toGraphPairHeadingKey } from "../../model/workspace/graph-pair-heading";
import { toGraphPanelListTarget } from "../../model/workspace/graph-panel-list-memory";
import { toGraphPairEdges } from "../../model/workspace/graph-person-semantics";
import { GraphDetailsPanel } from "./graph-details-panel";
import { GraphNetworkGroupHeader } from "./graph-network-group-header";
import { GraphNetworkHelp } from "./graph-network-help";
import { GraphNetworkPanelContent } from "./graph-network-panel-content";
import { GraphNetworkViewPanel } from "./graph-network-view-panel";
import { GraphPanelBackButton } from "./graph-panel-back-button";
import { useGraphPanelListMemory } from "./use-graph-panel-list-memory";

export const GRAPH_NETWORK_PANEL = { id: "graph-network-panel" } as const;

export type GraphNetworkAuxPanel = "help" | "view";

export type GraphNetworkPanels = {
  active: Nullable<GraphNetworkAuxPanel>;
  onClose: () => void;
  onGroupingChange: (grouping: NetworkGrouping) => void;
  onOpen: (panel: GraphNetworkAuxPanel) => void;
  onRestoreFocus: (panel: GraphNetworkAuxPanel) => void;
  requestedGrouping: NetworkGrouping;
};

export type GraphNetworkPanelView =
  { kind: "details"; target: GraphNetworkPanelTarget } | { kind: "help" } | { kind: "view" };

type GraphNetworkPanelProps = GraphNetworkPanelContentProps & {
  hasSelection: boolean;
  onClose: () => void;
  onOpenCharacter?: (characterId: string) => void;
  onRestoreFocus: () => void;
  panels: GraphNetworkPanels;
  view: Nullable<GraphNetworkPanelView>;
  widthClass: WorkspaceWidthClass;
};

type PanelText = {
  header?: ReactNode;
  heading?: string;
  labels?: { close: string; description: string };
  title: string;
};

type WorkspaceTranslator = ReturnType<typeof useTranslations<"relationships.workspace">>;

export function GraphNetworkPanel({
  hasSelection,
  onClose,
  onOpenCharacter,
  onRestoreFocus,
  panels,
  view,
  widthClass,
  ...content
}: GraphNetworkPanelProps) {
  const t = useTranslations("relationships.workspace");
  const [lastKind, setLastKind] = useState<Nullable<GraphNetworkPanelView["kind"]>>(
    view?.kind ?? null,
  );
  if (view !== null && view.kind !== lastKind) setLastKind(view.kind);
  const closingKind = view?.kind ?? lastKind;
  const isDetails = view === null || view.kind === "details";
  const text = view === null ? null : toPanelText({ index: content.index, t, view });
  const details = view?.kind === "details" ? view.target : null;
  const listMemory = useGraphPanelListMemory({
    onOpenCharacter: (characterId) => onOpenCharacter?.(characterId),
    scope: JSON.stringify(["network", content.reader]),
    target: toGraphPanelListTarget({
      characterId: details?.kind === "character" ? details.node.id : undefined,
      connectionId: details?.kind === "connection" ? details.connection.id : undefined,
    }),
  });
  const backNode =
    listMemory.backId === null || onOpenCharacter === undefined
      ? undefined
      : content.index.nodeById.get(listMemory.backId);
  const isPair = details?.kind === "connection";
  const backButton =
    backNode === undefined ? null : (
      <GraphPanelBackButton
        name={backNode.displayName}
        nameOverflow={isPair ? "wrap" : "truncate"}
        onBack={listMemory.goBack}
      />
    );

  return (
    <GraphDetailsPanel
      appearance="person"
      autoFocus={!isDetails || hasSelection}
      header={text?.header}
      heading={text?.heading}
      headingVariant={isDetails && !isPair ? "label" : "display"}
      id={GRAPH_NETWORK_PANEL.id}
      labels={text?.labels}
      onClose={isDetails ? onClose : panels.onClose}
      onRestoreFocus={() => {
        if (closingKind === null || closingKind === "details") {
          onRestoreFocus();
          return;
        }
        panels.onRestoreFocus(closingKind);
      }}
      open={view !== null}
      title={text?.title ?? t("panel.title")}
      widthClass={widthClass}
    >
      {isPair ? null : backButton}
      {view === null ? null : (
        <PanelBody
          {...content}
          listMemory={listMemory.list}
          pairBackAction={backButton}
          panels={panels}
          view={view}
        />
      )}
    </GraphDetailsPanel>
  );
}

export function toNetworkPanelView({
  aux,
  target,
}: {
  aux: Nullable<GraphNetworkAuxPanel>;
  target: Nullable<GraphNetworkPanelTarget>;
}): Nullable<GraphNetworkPanelView> {
  if (aux !== null) return { kind: aux };
  return target === null ? null : { kind: "details", target };
}

function PanelBody({
  pairBackAction,
  panels,
  view,
  ...content
}: GraphNetworkPanelContentProps & {
  pairBackAction: ReactNode;
  panels: GraphNetworkPanels;
  view: GraphNetworkPanelView;
}) {
  switch (view.kind) {
    case "details":
      return (
        <GraphNetworkPanelContent
          {...content}
          pairBackAction={pairBackAction}
          target={view.target}
        />
      );
    case "help":
      return <GraphNetworkHelp />;
    case "view":
      return (
        <GraphNetworkViewPanel
          effective={content.index.effectiveGrouping}
          isFallback={content.index.usedFallback && content.index.nodeById.size > 0}
          isImportanceUnknown={content.index.isImportanceUnknown}
          onChange={panels.onGroupingChange}
          requested={panels.requestedGrouping}
        />
      );
    default:
      return assertNever(view);
  }
}

function toDetailsText({
  index,
  t,
  target,
}: {
  index: NetworkIndex;
  t: WorkspaceTranslator;
  target: GraphNetworkPanelTarget;
}): PanelText {
  switch (target.kind) {
    case "aggregate":
      return {
        heading: t("network.panel.heading.aggregate"),
        title: t("networkPanel.aggregate.title", {
          source: target.sourceLabel,
          target: target.targetLabel,
        }),
      };
    case "character":
      return { heading: t("panel.person.heading.character"), title: target.node.displayName };
    case "connection":
      return {
        heading: t(
          `panel.person.heading.${toGraphPairHeadingKey(
            toGraphPairEdges({ connection: target.connection, edgeById: index.edgeById }).length,
          )}`,
        ),
        title: t("panel.connection.title", {
          source: target.first.displayName,
          target: target.second.displayName,
        }),
      };
    case "group":
      return {
        header: (
          <GraphNetworkGroupHeader
            name={target.label}
            subtitle={t(`networkGroup.kind.${index.effectiveGrouping}`)}
          />
        ),
        title: target.label,
      };
    default:
      return assertNever(target);
  }
}

function toPanelText({
  index,
  t,
  view,
}: {
  index: NetworkIndex;
  t: WorkspaceTranslator;
  view: GraphNetworkPanelView;
}): PanelText {
  switch (view.kind) {
    case "details":
      return toDetailsText({ index, t, target: view.target });
    case "help":
      return {
        labels: {
          close: t("networkControls.help.close"),
          description: t("networkControls.help.description"),
        },
        title: t("networkControls.help.title"),
      };
    case "view":
      return {
        labels: {
          close: t("networkControls.view.close"),
          description: t("networkControls.view.description"),
        },
        title: t("networkControls.view.title"),
      };
    default:
      return assertNever(view);
  }
}
