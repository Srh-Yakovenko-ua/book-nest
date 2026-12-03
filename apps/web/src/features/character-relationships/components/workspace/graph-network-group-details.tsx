"use client";

import { ArrowRight, Link2, MapIcon, Network, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef } from "react";

import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import type { GraphNetworkGroupLinkItem } from "./graph-network-group-links";
import type { GraphNetworkGroupMember } from "./graph-network-group-members";
import type { GraphNetworkGroupTab } from "./graph-scene-context";

import { GraphNetworkGroupLinkRow, GraphNetworkGroupLinks } from "./graph-network-group-links";
import { GraphNetworkGroupMembers } from "./graph-network-group-members";
import { GRAPH_PANEL_STATS } from "./graph-panel-stats";
import { GRAPH_NETWORK_GROUP_TABS } from "./graph-scene-context";

const GROUP_DETAILS = {
  relatedPreview: 3,
} as const;

type GraphNetworkGroupDetailsProps = {
  canOpenMap: boolean;
  groupLabel: string;
  internalPairCount: number;
  links: readonly GraphNetworkGroupLinkItem[];
  members: readonly GraphNetworkGroupMember[];
  onOpenAggregate: (aggregateId: string) => void;
  onOpenGroup: (bucketId: string) => void;
  onOpenMap: () => void;
  onPickCharacter: (characterId: string) => void;
  onTabChange: (tab: GraphNetworkGroupTab) => void;
  tab: GraphNetworkGroupTab;
};

export function GraphNetworkGroupDetails({
  canOpenMap,
  groupLabel,
  internalPairCount,
  links,
  members,
  onOpenAggregate,
  onOpenGroup,
  onOpenMap,
  onPickCharacter,
  onTabChange,
  tab,
}: GraphNetworkGroupDetailsProps) {
  const t = useTranslations("relationships.workspace.networkGroup");
  const relatedId = useId();
  const linksTab = useRef<HTMLButtonElement>(null);

  function showAllLinks() {
    onTabChange("links");
    requestAnimationFrame(() => linksTab.current?.focus());
  }

  return (
    <Tabs
      className="min-h-0 flex-1 gap-3"
      onValueChange={(value) => {
        const next = GRAPH_NETWORK_GROUP_TABS.find((entry) => entry === value);
        if (next !== undefined) onTabChange(next);
      }}
      value={tab}
    >
      <TabsList aria-label={t("tabs.label")} className="w-full">
        <TabsTrigger value="overview">{t("tabs.overview")}</TabsTrigger>
        <TabsTrigger value="members">{t("tabs.members", { count: members.length })}</TabsTrigger>
        <TabsTrigger ref={linksTab} value="links">
          {t("tabs.links")}
        </TabsTrigger>
      </TabsList>
      <TabsContent className="flex flex-col gap-3.5" value="overview">
        <section aria-label={t("stats.label")} className={GRAPH_PANEL_STATS.section}>
          <ul className={GRAPH_PANEL_STATS.list.trio}>
            <li>
              <StatCard
                {...GRAPH_PANEL_STATS.card}
                icon="users-round"
                iconSlot={<UsersRound aria-hidden />}
                label={<span className={GRAPH_PANEL_STATS.label}>{t("stats.members")}</span>}
                value={members.length}
              />
            </li>
            <li>
              <StatCard
                {...GRAPH_PANEL_STATS.card}
                icon="layers"
                iconSlot={<Network aria-hidden />}
                label={<span className={GRAPH_PANEL_STATS.label}>{t("stats.linkedGroups")}</span>}
                value={links.length}
              />
            </li>
            <li>
              <StatCard
                {...GRAPH_PANEL_STATS.card}
                icon="link"
                iconSlot={<Link2 aria-hidden />}
                label={<span className={GRAPH_PANEL_STATS.label}>{t("stats.internalPairs")}</span>}
                value={internalPairCount}
              />
            </li>
          </ul>
        </section>
        {canOpenMap ? (
          <Button className="w-full" onClick={onOpenMap} type="button">
            <MapIcon aria-hidden />
            {t("openMap")}
          </Button>
        ) : null}
        <section aria-labelledby={relatedId} className="flex flex-col gap-2">
          <h3 className="font-heading text-base font-semibold text-ink" id={relatedId}>
            {t("related.title")}
          </h3>
          {links.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("related.empty")}</p>
          ) : (
            <>
              <ul className="flex flex-col gap-1.5">
                {links.slice(0, GROUP_DETAILS.relatedPreview).map((item) => (
                  <li className="min-w-0" key={item.aggregateId}>
                    <GraphNetworkGroupLinkRow
                      item={item}
                      label={t("related.open", { count: item.pairCount, name: item.label })}
                      onOpen={() => onOpenGroup(item.bucketId)}
                    />
                  </li>
                ))}
              </ul>
              <Button className="w-full" onClick={showAllLinks} type="button" variant="outline">
                {t("related.viewAll", { count: links.length })}
                <ArrowRight aria-hidden />
              </Button>
            </>
          )}
        </section>
      </TabsContent>
      <TabsContent className="flex min-h-0 flex-col" value="members">
        <GraphNetworkGroupMembers
          groupLabel={groupLabel}
          members={members}
          onSelect={onPickCharacter}
        />
      </TabsContent>
      <TabsContent value="links">
        <GraphNetworkGroupLinks
          internalPairCount={internalPairCount}
          items={links}
          onOpenAggregate={onOpenAggregate}
        />
      </TabsContent>
    </Tabs>
  );
}
