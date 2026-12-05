"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { assertNever } from "@/lib/assert-never";

import type { NetworkIndex } from "../../model/workspace/graph-network-index";
import type { GraphNetworkPanelEntry } from "../../model/workspace/graph-network-panel-memory";
import type { GraphNetworkPanelContentProps } from "./graph-network-panel-content";
import type { GraphNetworkPanelTarget } from "./graph-network-panel-target";
import type { GraphNetworkPanelMemoryView } from "./use-graph-network-panel-memory";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { toGraphPairHeadingKey } from "../../model/workspace/graph-pair-heading";
import { toGraphPairEdges } from "../../model/workspace/graph-person-semantics";
import { GraphDetailsPanel } from "./graph-details-panel";
import { GraphNetworkGroupHeader } from "./graph-network-group-header";
import { GraphNetworkHelp } from "./graph-network-help";
import { GraphNetworkPanelContent } from "./graph-network-panel-content";
import { GraphPanelBackButton } from "./graph-panel-back-button";
import { useGraphNetworkPanelMemory } from "./use-graph-network-panel-memory";

export const GRAPH_NETWORK_PANEL = { id: "graph-network-panel" } as const;

export type GraphNetworkAuxPanel = "help";

export type GraphNetworkPanels = {
  active: Nullable<GraphNetworkAuxPanel>;
  isFocusRestored: boolean;
  onClose: () => void;
  onOpen: (panel: GraphNetworkAuxPanel) => void;
  onRestoreFocus: (panel: GraphNetworkAuxPanel) => void;
};

export type GraphNetworkPanelView =
  | { kind: "details"; target: GraphNetworkPanelTarget }
  | { kind: "help"; suspended: Nullable<GraphNetworkPanelTarget> };

type GraphNetworkPanelProps = GraphNetworkPanelContentProps & {
  hasSelection: boolean;
  onClose: () => void;
  onOpenEntry: (entry: GraphNetworkPanelEntry) => void;
  onRestoreFocus: () => void;
  panels: GraphNetworkPanels;
  resolveEntry: (entry: GraphNetworkPanelEntry) => Nullable<GraphNetworkPanelTarget>;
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
  onOpenEntry,
  onRestoreFocus,
  panels,
  resolveEntry,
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
  const memory = useGraphNetworkPanelMemory({
    bookId: content.bookId,
    details,
    focusBucketId: content.focusBucketId,
    isFocusRestored: panels.isFocusRestored,
    onOpenEntry,
    panelId: GRAPH_NETWORK_PANEL.id,
    reader: content.reader,
    resolveEntry,
    target: toSelectedTarget(view),
  });
  const isPair = details?.kind === "connection";
  const backButton =
    memory.back === null ? null : (
      <GraphPanelBackButton
        label={toBackLabel({ parent: memory.back.parent, t })}
        nameOverflow={isPair ? "wrap" : "truncate"}
        onBack={memory.back.onBack}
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
      {isPair || !isDetails ? null : backButton}
      {view === null ? null : (
        <PanelBody {...content} memory={memory} pairBackAction={backButton} view={view} />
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
  if (aux !== null) return { kind: aux, suspended: target };
  return target === null ? null : { kind: "details", target };
}

function PanelBody({
  pairBackAction,
  view,
  ...content
}: GraphNetworkPanelContentProps & {
  memory: GraphNetworkPanelMemoryView;
  pairBackAction: ReactNode;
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
    default:
      return assertNever(view);
  }
}

function toBackLabel({
  parent,
  t,
}: {
  parent: GraphNetworkPanelTarget;
  t: WorkspaceTranslator;
}): string {
  switch (parent.kind) {
    case "aggregate":
      return t("networkPanel.back.aggregate", {
        source: parent.ends.first.label,
        target: parent.ends.second.label,
      });
    case "character":
      return t("panel.backTo", { name: parent.node.displayName });
    case "connection":
      return t("networkPanel.back.pair", {
        source: parent.first.displayName,
        target: parent.second.displayName,
      });
    case "group":
      return t("networkPanel.back.group", { kind: parent.bucket.label.kind, name: parent.label });
    default:
      return assertNever(parent);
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
        heading: t("network.panel.heading.aggregate", { kind: target.ends.kind }),
        title: t("networkPanel.aggregate.title", {
          source: target.ends.first.label,
          target: target.ends.second.label,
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
            kind={target.bucket.label.kind}
            name={target.label}
            subtitle={
              target.context === "focused"
                ? undefined
                : t("networkGroup.summary", {
                    linkedGroups:
                      index.summaryByBucketId.get(target.bucket.id)?.linkedGroupCount ?? 0,
                    members: target.bucket.memberIds.length,
                  })
            }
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
    default:
      return assertNever(view);
  }
}

function toSelectedTarget(
  view: Nullable<GraphNetworkPanelView>,
): Nullable<GraphNetworkPanelTarget> {
  if (view === null) return null;
  switch (view.kind) {
    case "details":
      return view.target;
    case "help":
      return view.suspended;
    default:
      return assertNever(view);
  }
}
