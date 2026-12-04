"use client";

import type { CharacterGraphNodeView } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { TreePairSemantics } from "../../model/workspace/graph-tree-pairs";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";

import { toRelationshipPairEdge } from "../../model/relationship-pair-presentation";
import { useRelationshipPairLabel } from "../../model/use-relationship-pair-label";
import { toTreeEntryStyle } from "../../model/workspace/graph-tree-pairs";
import { GraphConnectionDetails } from "./graph-connection-details";
import { GraphPairEdgeSummary } from "./graph-pair-edge-summary";
import { GRAPH_TREE_TONES } from "./graph-tree-tones";

type GraphTreePairDetailsProps = {
  actions: RelationshipActions;
  backAction?: ReactNode;
  bookId: string;
  first: CharacterGraphNodeView;
  pair: TreePairSemantics;
  reader: GraphReaderKey;
  second: CharacterGraphNodeView;
};

export function GraphTreePairDetails({
  actions,
  backAction,
  bookId,
  first,
  pair,
  reader,
  second,
}: GraphTreePairDetailsProps) {
  const t = useTranslations("relationships.workspace.tree");
  const toPairLabel = useRelationshipPairLabel();
  const entryById = new Map(pair.entries.map((entry) => [entry.edge.id, entry] as const));

  return (
    <GraphConnectionDetails
      actions={actions}
      backAction={backAction}
      contentKey={JSON.stringify([bookId, reader, pair.connectionId])}
      edges={pair.entries.map((entry) => entry.edge)}
      key={pair.connectionId}
      participants={{ first, second }}
      renderEdge={({ edge, ids }) => {
        const entry = entryById.get(edge.id);
        if (entry === undefined) return null;
        const tone = GRAPH_TREE_TONES[toTreeEntryStyle(entry)];
        const label = toPairLabel({ edge: toRelationshipPairEdge(edge), first, second });
        return (
          <GraphPairEdgeSummary
            caption={entry.kind === "conflict" ? t("styles.conflict") : label.category}
            edge={edge}
            icon={tone.icon}
            ids={ids}
            title={label.title}
            toneClassName={cn(tone.badge, tone.iconColor)}
          />
        );
      }}
      renderNotice={(shownEdges) =>
        shownEdges.some((edge) => entryById.get(edge.id)?.kind === "conflict") ? (
          <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs wrap-anywhere text-foreground">
            {t("panel.conflictHint")}
          </p>
        ) : null
      }
      scope={{ bookId, kind: "book" }}
    />
  );
}
