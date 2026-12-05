"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";
import type {
  GraphNetworkGroupTab,
  GraphNetworkListSnapshot,
} from "../../model/workspace/graph-network-panel-memory";
import type {
  GraphNetworkGroupRelated,
  GraphNetworkOpenAggregate,
} from "./graph-network-group-links";
import type { GraphNetworkGroupMember } from "./graph-network-group-members";

import { GRAPH_NETWORK_GROUP_TABS } from "../../model/workspace/graph-network-panel-memory";
import { GraphNetworkGroupLinks } from "./graph-network-group-links";
import { GraphNetworkGroupMembers } from "./graph-network-group-members";

type GraphNetworkGroupDetailsProps = {
  kind: NetworkBucketLabel["kind"];
  members: readonly GraphNetworkGroupMember[];
  onOpenAggregate: GraphNetworkOpenAggregate;
  onOpenMember: (input: { characterId: string; list: GraphNetworkListSnapshot }) => void;
  onTabChange: (tab: GraphNetworkGroupTab) => void;
  related: GraphNetworkGroupRelated;
  restored: Nullable<GraphNetworkListSnapshot>;
  tab: GraphNetworkGroupTab;
};

export function GraphNetworkGroupDetails({
  kind,
  members,
  onOpenAggregate,
  onOpenMember,
  onTabChange,
  related,
  restored,
  tab,
}: GraphNetworkGroupDetailsProps) {
  const t = useTranslations("relationships.workspace.networkGroup.tabs");

  return (
    <Tabs
      className="gap-3"
      onValueChange={(value) => {
        const next = GRAPH_NETWORK_GROUP_TABS.find((entry) => entry === value);
        if (next !== undefined) onTabChange(next);
      }}
      value={tab}
    >
      <TabsList aria-label={t("label")} className="w-full">
        <TabsTrigger value="members">{t("members", { count: members.length })}</TabsTrigger>
        <TabsTrigger value="links">{t("links", { count: related.groups.length })}</TabsTrigger>
      </TabsList>
      <TabsContent value="members">
        <GraphNetworkGroupMembers
          initial={restored}
          kind={kind}
          members={members}
          onOpen={onOpenMember}
        />
      </TabsContent>
      <TabsContent value="links">
        <GraphNetworkGroupLinks
          initial={restored}
          kind={kind}
          onOpen={onOpenAggregate}
          preview={null}
          related={related}
        />
      </TabsContent>
    </Tabs>
  );
}
