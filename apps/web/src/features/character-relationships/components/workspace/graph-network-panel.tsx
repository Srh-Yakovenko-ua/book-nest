"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { assertNever } from "@/lib/assert-never";

import type { NetworkGrouping } from "../../model/workspace/graph-workspace-params";
import type { GraphNetworkPanelContentProps } from "./graph-network-panel-content";
import type { GraphNetworkPanelTarget } from "./graph-network-panel-target";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { GraphDetailsPanel } from "./graph-details-panel";
import { GraphNetworkGroupHeader } from "./graph-network-group-header";
import { GraphNetworkHelp } from "./graph-network-help";
import { GraphNetworkPanelContent } from "./graph-network-panel-content";
import { GraphNetworkViewPanel } from "./graph-network-view-panel";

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
  const text =
    view === null ? null : toPanelText({ grouping: content.index.effectiveGrouping, t, view });

  return (
    <GraphDetailsPanel
      appearance="person"
      autoFocus={!isDetails || hasSelection}
      header={text?.header}
      heading={text?.heading}
      headingVariant={isDetails ? "label" : "display"}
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
      {view === null ? null : <PanelBody {...content} panels={panels} view={view} />}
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
  panels,
  view,
  ...content
}: GraphNetworkPanelContentProps & {
  panels: GraphNetworkPanels;
  view: GraphNetworkPanelView;
}) {
  switch (view.kind) {
    case "details":
      return <GraphNetworkPanelContent {...content} target={view.target} />;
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
  grouping,
  t,
  target,
}: {
  grouping: NetworkGrouping;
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
        heading: t("panel.person.heading.connection"),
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
            subtitle={t(`networkGroup.kind.${grouping}`)}
          />
        ),
        title: target.label,
      };
    default:
      return assertNever(target);
  }
}

function toPanelText({
  grouping,
  t,
  view,
}: {
  grouping: NetworkGrouping;
  t: WorkspaceTranslator;
  view: GraphNetworkPanelView;
}): PanelText {
  switch (view.kind) {
    case "details":
      return toDetailsText({ grouping, t, target: view.target });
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
