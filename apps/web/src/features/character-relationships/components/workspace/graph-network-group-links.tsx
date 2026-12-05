"use client";

import type { Nullable } from "@app/shared";

import { ChevronRight, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { TruncatedText } from "@/components/truncated-text";
import { cn } from "@/lib/utils";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";
import type { GraphNetworkListSnapshot } from "../../model/workspace/graph-network-panel-memory";
import type { GraphNetworkListControls } from "./graph-network-panel-list";

import { GraphNetworkPanelList } from "./graph-network-panel-list";
import { NETWORK_PANEL_STYLES } from "./graph-network-panel-styles";

export type GraphNetworkGroupLinkItem = {
  aggregateId: string;
  label: string;
  memberCount: number;
  pairCount: number;
};

export type GraphNetworkGroupRelated = {
  groups: readonly GraphNetworkGroupLinkItem[];
  ungrouped: Nullable<Pick<GraphNetworkGroupLinkItem, "aggregateId" | "pairCount">>;
};

export type GraphNetworkOpenAggregate = (input: {
  aggregateId: string;
  list: GraphNetworkListSnapshot;
}) => void;

type GraphNetworkGroupLinkRowProps = {
  context: string;
  kind: NetworkBucketLabel["kind"];
  name: string;
  onOpen: () => void;
};

type GraphNetworkGroupLinksProps = {
  controls?: GraphNetworkListControls;
  initial: Nullable<GraphNetworkListSnapshot>;
  isPartial: boolean;
  kind: NetworkBucketLabel["kind"];
  onListChange?: (list: GraphNetworkListSnapshot) => void;
  onOpen: GraphNetworkOpenAggregate;
  preview: Nullable<number>;
  related: GraphNetworkGroupRelated;
  title?: string;
};

export function GraphNetworkGroupLinks({
  controls,
  initial,
  isPartial,
  kind,
  onListChange,
  onOpen,
  preview,
  related,
  title,
}: GraphNetworkGroupLinksProps) {
  const t = useTranslations("relationships.workspace.networkGroup");
  const { ungrouped } = related;

  return (
    <GraphNetworkPanelList
      controls={controls}
      emptyText={t("related.empty", { kind })}
      footer={(snapshotOf) =>
        ungrouped === null ? null : (
          <div className="min-w-0" data-network-row={ungrouped.aggregateId}>
            <GraphNetworkGroupLinkRow
              context={t("pairs", { count: ungrouped.pairCount })}
              kind="ungrouped"
              name={t("related.ungrouped")}
              onOpen={() =>
                onOpen({
                  aggregateId: ungrouped.aggregateId,
                  list: snapshotOf(ungrouped.aggregateId),
                })
              }
            />
          </div>
        )
      }
      initial={initial}
      isPartial={isPartial}
      items={related.groups}
      keyOf={(item) => item.aggregateId}
      namesOf={(item) => [item.label]}
      onListChange={onListChange}
      preview={preview}
      renderItem={(item, row) => (
        <GraphNetworkGroupLinkRow
          context={t("linkContext", { members: item.memberCount, pairs: item.pairCount })}
          kind="group"
          name={item.label}
          onOpen={() => onOpen({ aggregateId: item.aggregateId, list: row.snapshot() })}
        />
      )}
      searchLabel={t("related.search")}
      title={title}
      unit="groups"
    />
  );
}

function GraphNetworkGroupLinkRow({ context, kind, name, onOpen }: GraphNetworkGroupLinkRowProps) {
  return (
    <button className={NETWORK_PANEL_STYLES.row} onClick={() => onOpen()} type="button">
      <span
        aria-hidden
        className={cn(NETWORK_PANEL_STYLES.rowParts.icon, NETWORK_PANEL_STYLES.groupIcon[kind])}
      >
        <UsersRound className="size-4" />
      </span>
      <span className={NETWORK_PANEL_STYLES.rowParts.body}>
        <TruncatedText className={NETWORK_PANEL_STYLES.rowParts.name} lines={2} text={name} />
        <span className={cn(NETWORK_PANEL_STYLES.rowParts.context, "tabular-nums")}>{context}</span>
      </span>
      <ChevronRight aria-hidden className={NETWORK_PANEL_STYLES.rowParts.chevron} />
    </button>
  );
}
