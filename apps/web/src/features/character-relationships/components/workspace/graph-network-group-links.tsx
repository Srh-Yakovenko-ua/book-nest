"use client";

import type { Nullable } from "@app/shared";

import { ChevronRight, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { TruncatedText } from "@/components/truncated-text";
import { cn } from "@/lib/utils";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";
import type { GraphNetworkListSnapshot } from "../../model/workspace/graph-network-panel-memory";

import { GraphNetworkPanelList } from "./graph-network-panel-list";
import { NETWORK_PANEL_STYLES } from "./graph-network-panel-styles";

export type GraphNetworkGroupLinkItem = {
  aggregateId: string;
  label: string;
  pairCount: number;
};

export type GraphNetworkGroupRelated = {
  groups: readonly GraphNetworkGroupLinkItem[];
  ungrouped: Nullable<Omit<GraphNetworkGroupLinkItem, "label">>;
};

export type GraphNetworkOpenAggregate = (input: {
  aggregateId: string;
  list: GraphNetworkListSnapshot;
}) => void;

type GraphNetworkGroupLinkRowProps = {
  kind: NetworkBucketLabel["kind"];
  name: string;
  onOpen: () => void;
  pairCount: number;
};

type GraphNetworkGroupLinksProps = {
  initial: Nullable<GraphNetworkListSnapshot>;
  kind: NetworkBucketLabel["kind"];
  onListChange?: (list: GraphNetworkListSnapshot) => void;
  onOpen: GraphNetworkOpenAggregate;
  preview: Nullable<number>;
  related: GraphNetworkGroupRelated;
  title?: string;
};

export function GraphNetworkGroupLinks({
  initial,
  kind,
  onListChange,
  onOpen,
  preview,
  related,
  title,
}: GraphNetworkGroupLinksProps) {
  const t = useTranslations("relationships.workspace.networkGroup.related");
  const { ungrouped } = related;

  return (
    <GraphNetworkPanelList
      emptyText={t("empty", { kind })}
      footer={(snapshotOf) =>
        ungrouped === null ? null : (
          <div className="min-w-0" data-network-row={ungrouped.aggregateId}>
            <GraphNetworkGroupLinkRow
              kind="ungrouped"
              name={t("ungrouped")}
              onOpen={() =>
                onOpen({
                  aggregateId: ungrouped.aggregateId,
                  list: snapshotOf(ungrouped.aggregateId),
                })
              }
              pairCount={ungrouped.pairCount}
            />
          </div>
        )
      }
      initial={initial}
      items={related.groups}
      keyOf={(item) => item.aggregateId}
      namesOf={(item) => [item.label]}
      onListChange={onListChange}
      preview={preview}
      renderItem={(item, row) => (
        <GraphNetworkGroupLinkRow
          kind="group"
          name={item.label}
          onOpen={() => onOpen({ aggregateId: item.aggregateId, list: row.snapshot() })}
          pairCount={item.pairCount}
        />
      )}
      searchLabel={t("search")}
      title={title}
    />
  );
}

function GraphNetworkGroupLinkRow({
  kind,
  name,
  onOpen,
  pairCount,
}: GraphNetworkGroupLinkRowProps) {
  const t = useTranslations("relationships.workspace.networkGroup");

  return (
    <button className={NETWORK_PANEL_STYLES.row} onClick={() => onOpen()} type="button">
      <span
        aria-hidden
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-lg",
          NETWORK_PANEL_STYLES.groupIcon[kind],
        )}
      >
        <UsersRound className="size-4" />
      </span>
      <TruncatedText className="min-w-0 flex-1 text-sm font-medium" text={name} />
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {t("pairs", { count: pairCount })}
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}
