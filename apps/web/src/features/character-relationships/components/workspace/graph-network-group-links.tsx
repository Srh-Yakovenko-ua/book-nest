"use client";

import type { RelationshipCategory } from "@app/shared";

import { ChevronRight, Link2, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { TruncatedText } from "@/components/truncated-text";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import { GraphNetworkPanelList } from "./graph-network-panel-list";

const GROUP_LINK_ROW = {
  metaSeparator: " · ",
} as const;

export type GraphNetworkGroupLinkItem = {
  aggregateId: string;
  bucketId: string;
  categories: readonly RelationshipCategory[];
  label: string;
  pairCount: number;
};

type GraphNetworkGroupLinkRowProps = {
  item: GraphNetworkGroupLinkItem;
  label: string;
  onOpen: () => void;
};

type GraphNetworkGroupLinksProps = {
  internalPairCount: number;
  items: readonly GraphNetworkGroupLinkItem[];
  onOpenAggregate: (aggregateId: string) => void;
};

export function GraphNetworkGroupLinkRow({ item, label, onOpen }: GraphNetworkGroupLinkRowProps) {
  const t = useTranslations("relationships.workspace.networkGroup");
  const labels = useRelationshipLabels();
  const meta = [t("pairs", { count: item.pairCount }), ...item.categories.map(labels.category)];

  return (
    <button
      aria-label={label}
      className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card px-2.5 py-1.5 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
      onClick={onOpen}
      type="button"
    >
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-icon"
      >
        <UsersRound className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <TruncatedText className="text-sm font-medium" text={item.label} />
        <span className="truncate text-xs text-muted-foreground">
          {meta.join(GROUP_LINK_ROW.metaSeparator)}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

export function GraphNetworkGroupLinks({
  internalPairCount,
  items,
  onOpenAggregate,
}: GraphNetworkGroupLinksProps) {
  const t = useTranslations("relationships.workspace.networkGroup.links");

  return (
    <div className="flex flex-col gap-3">
      {internalPairCount > 0 ? (
        <p className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm">
          <Link2 aria-hidden className="size-4 shrink-0 text-icon" />
          {t("internal", { count: internalPairCount })}
        </p>
      ) : null}
      <GraphNetworkPanelList
        emptyText={t("empty")}
        items={items}
        keyOf={(item) => item.aggregateId}
        namesOf={(item) => [item.label]}
        renderItem={(item) => (
          <GraphNetworkGroupLinkRow
            item={item}
            label={t("open", { count: item.pairCount, name: item.label })}
            onOpen={() => onOpenAggregate(item.aggregateId)}
          />
        )}
        title={t("title")}
      />
    </div>
  );
}
