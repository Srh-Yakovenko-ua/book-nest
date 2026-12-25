"use client";

import type { Nullable } from "@app/shared";

import { ArrowLeft, UsersRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";

import { TooltipHint } from "@/components/tooltip-hint";
import { TruncatedText } from "@/components/truncated-text";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";
import type {
  GraphNetworkScopeNote,
  GraphNetworkStatsScope,
} from "../../model/workspace/graph-network-stats";
import type { GraphStatsCardSpec } from "./graph-stats-cards";

import { GRAPH_NETWORK_SCOPE_NOTES } from "../../model/workspace/graph-network-stats";
import { GraphStatCard, GraphStatHint } from "./graph-stats-cards";
import { useNetworkBucketLabel } from "./use-network-bucket-label";

type GraphNetworkFocusTotals = { linkedGroups: number; members: number };

const FOCUS_BAR = {
  breadcrumb: "max-w-full min-w-0 @max-2xl/workspace:basis-full",
  cardList: "flex flex-wrap gap-2",
  cards: {
    linkedGroups: { icon: "layers", key: "linkedGroups" },
    members: { icon: "users-round", key: "members" },
  },
  hitArea: "relative after:absolute after:inset-x-0 after:-inset-y-2",
  notes:
    "flex flex-col text-xs text-muted-foreground @max-2xl/workspace:order-last @max-2xl/workspace:basis-full",
  openMembers: "@max-2xl/workspace:after:-inset-x-1 @2xl/workspace:ms-auto",
  openMembersLabel: "@max-2xl/workspace:sr-only",
  row: "flex flex-wrap items-center gap-x-2 gap-y-1 @2xl/workspace:gap-x-4",
  title: {
    group: "font-semibold text-foreground",
    neutral: "font-medium text-muted-foreground",
  },
} as const satisfies {
  breadcrumb: string;
  cardList: string;
  cards: Record<keyof GraphNetworkFocusTotals, GraphStatsCardSpec<keyof GraphNetworkFocusTotals>>;
  hitArea: string;
  notes: string;
  openMembers: string;
  openMembersLabel: string;
  row: string;
  title: Record<"group" | "neutral", string>;
};

export type GraphNetworkFocusHeading =
  | { kind: "filtered"; label: NetworkBucketLabel; totals: GraphNetworkFocusTotals }
  | { kind: "group"; label: NetworkBucketLabel; totals: GraphNetworkFocusTotals }
  | { kind: "unconfirmed" };

type GraphNetworkFocusBarProps = {
  heading: GraphNetworkFocusHeading;
  onBack: () => void;
  onOpenMembers: Nullable<() => void>;
  scope: GraphNetworkStatsScope;
};

type GraphNetworkFocusStatsProps = {
  kind: NetworkBucketLabel["kind"];
  scope: GraphNetworkStatsScope;
  totals: GraphNetworkFocusTotals;
};

export function GraphNetworkFocusBar({
  heading,
  onBack,
  onOpenMembers,
  scope,
}: GraphNetworkFocusBarProps) {
  const t = useTranslations("relationships.workspace.network.focus");
  const toLabel = useNetworkBucketLabel();
  const title = heading.kind === "unconfirmed" ? t("pending") : toLabel(heading.label);
  const isGroup = heading.kind !== "unconfirmed" && heading.label.kind === "group";

  return (
    <div className={FOCUS_BAR.row}>
      <Breadcrumb aria-label={t("breadcrumb")} className={FOCUS_BAR.breadcrumb}>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <button
                className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-sm px-2 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={onBack}
                type="button"
              >
                <ArrowLeft aria-hidden className="size-4" />
                {t("overview")}
              </button>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem className="min-w-0">
            <h2 className="flex min-w-0 font-sans text-sm">
              <BreadcrumbPage
                className={cn(
                  "flex min-w-0",
                  isGroup ? FOCUS_BAR.title.group : FOCUS_BAR.title.neutral,
                )}
              >
                <TruncatedText text={title} />
              </BreadcrumbPage>
            </h2>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {heading.kind === "unconfirmed" ? null : (
        <GraphNetworkFocusStats kind={heading.label.kind} scope={scope} totals={heading.totals} />
      )}
      {onOpenMembers === null ? null : (
        <TooltipHint label={t("openMembers")}>
          <Button
            className={cn(FOCUS_BAR.hitArea, FOCUS_BAR.openMembers)}
            onClick={onOpenMembers}
            size="sm"
            type="button"
            variant="outline"
          >
            <UsersRound aria-hidden />
            <span className={FOCUS_BAR.openMembersLabel}>{t("openMembers")}</span>
          </Button>
        </TooltipHint>
      )}
    </div>
  );
}

function GraphNetworkFocusStats({ kind, scope, totals }: GraphNetworkFocusStatsProps) {
  const t = useTranslations("relationships.workspace.network.focus.stats");
  const tScope = useTranslations("relationships.workspace.network.stats.scope");
  const locale = useLocale();
  const scopeId = useId();
  const notes: readonly GraphNetworkScopeNote[] = GRAPH_NETWORK_SCOPE_NOTES[scope];
  const hasNotes = notes.length > 0;

  return (
    <>
      <ul
        aria-describedby={hasNotes ? scopeId : undefined}
        aria-label={t("label")}
        className={FOCUS_BAR.cardList}
      >
        <GraphStatCard
          card={FOCUS_BAR.cards.members}
          density="context"
          label={t("members", { kind })}
          value={formatNumber(totals.members, locale)}
        />
        <GraphStatCard
          card={FOCUS_BAR.cards.linkedGroups}
          density="context"
          hint={
            <GraphStatHint
              label={t("linkedGroupsHintLabel")}
              text={t("linkedGroupsHint", { kind })}
            />
          }
          label={t("linkedGroups")}
          value={formatNumber(totals.linkedGroups, locale)}
        />
      </ul>
      {hasNotes ? (
        <div className={FOCUS_BAR.notes} id={scopeId}>
          {notes.map((note) => (
            <p key={note}>{tScope(note)}</p>
          ))}
        </div>
      ) : null}
    </>
  );
}
