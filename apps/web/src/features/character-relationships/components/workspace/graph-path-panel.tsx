"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { GraphPathPanelContent } from "../../model/workspace/graph-path-panel";
import type { GraphPathSearchMode } from "../../model/workspace/graph-path-status";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";

import { GraphCharacterDetails } from "./graph-character-details";
import { GraphConnectionDetails } from "./graph-connection-details";
import { GraphDetailsPanel } from "./graph-details-panel";
import { GraphPathHelp } from "./graph-path-help";
import { GRAPH_PATH_IDS } from "./graph-path-ids";
import { GraphPersonEdgeRow } from "./graph-person-edge-row";

type GraphPathSidePanelProps = {
  bookId: string;
  content: Nullable<GraphPathPanelContent>;
  isSplit: boolean;
  mode: GraphPathSearchMode;
  nodes: readonly CharacterGraphNodeView[];
  onClose: () => void;
  onExplore: (characterId: string) => void;
  onRestoreFocus: () => void;
  reader: GraphReaderKey;
  relationshipActions: RelationshipActions;
};

type ShownPanel = Pick<GraphPathSidePanelProps, "nodes"> & { content: GraphPathPanelContent };

type StepContentProps = Pick<
  GraphPathSidePanelProps,
  "bookId" | "nodes" | "reader" | "relationshipActions"
> & {
  content: Extract<GraphPathPanelContent, { kind: "step" }>;
};

export function GraphPathSidePanel({
  bookId,
  content,
  isSplit,
  mode,
  nodes,
  onClose,
  onExplore,
  onRestoreFocus,
  reader,
  relationshipActions,
}: GraphPathSidePanelProps) {
  const t = useTranslations("relationships.workspace");
  const [lastShown, setLastShown] = useState<Nullable<ShownPanel>>(null);
  if (content !== null && lastShown?.content !== content) setLastShown({ content, nodes });
  const shownContent = content ?? lastShown?.content ?? null;
  const shownNodes = content === null ? (lastShown?.nodes ?? nodes) : nodes;
  const isHelp = shownContent?.kind === "help";
  const helpOrStepTitle = isHelp ? t("path.help.title") : t("path.stepTitle");

  return (
    <GraphDetailsPanel
      appearance="default"
      autoFocus
      focusKey={toFocusKey(shownContent)}
      id={isHelp ? GRAPH_PATH_IDS.help : GRAPH_PATH_IDS.details}
      labels={
        isHelp
          ? { close: t("help.panel.close"), description: t("path.help.description") }
          : undefined
      }
      onClose={onClose}
      onRestoreFocus={onRestoreFocus}
      open={content !== null}
      title={shownContent?.kind === "character" ? shownContent.node.displayName : helpOrStepTitle}
      widthClass={isSplit ? "wide" : "compact"}
    >
      {isHelp ? <GraphPathHelp mode={mode} /> : null}
      {shownContent?.kind === "character" ? (
        <GraphCharacterDetails
          bookId={bookId}
          node={shownContent.node}
          onExplore={() => onExplore(shownContent.node.id)}
        />
      ) : null}
      {shownContent?.kind === "step" ? (
        <StepContent
          bookId={bookId}
          content={shownContent}
          nodes={shownNodes}
          reader={reader}
          relationshipActions={relationshipActions}
        />
      ) : null}
    </GraphDetailsPanel>
  );
}

function StepContent({ bookId, content, nodes, reader, relationshipActions }: StepContentProps) {
  const { edge } = content;
  const source = nodes.find((node) => node.id === edge.source);
  const target = nodes.find((node) => node.id === edge.target);
  if (source === undefined || target === undefined) return null;

  return (
    <GraphConnectionDetails
      actions={relationshipActions}
      contentKey={JSON.stringify([bookId, reader])}
      edges={[edge]}
      key={edge.id}
      participants={{ first: source, second: target }}
      renderEdge={({ edge: shownEdge, ids }) => (
        <GraphPersonEdgeRow edge={shownEdge} first={source} ids={ids} second={target} />
      )}
      scope={{ bookId, kind: "book" }}
    />
  );
}

function toFocusKey(content: Nullable<GraphPathPanelContent>): string {
  if (content === null) return "closed";
  if (content.kind === "character") return `character:${content.node.id}`;
  if (content.kind === "step") return `step:${content.edge.id}`;
  return content.kind;
}
