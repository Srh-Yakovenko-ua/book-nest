"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";
import type { GraphNetworkListSnapshot } from "../../model/workspace/graph-network-panel-memory";

import { GraphNetworkPanelList } from "./graph-network-panel-list";
import { NETWORK_PANEL_STYLES } from "./graph-network-panel-styles";

export type GraphNetworkGroupMember = {
  isOffMap: boolean;
  node: CharacterGraphNodeView;
};

type GraphNetworkGroupMembersProps = {
  initial: Nullable<GraphNetworkListSnapshot>;
  kind: NetworkBucketLabel["kind"];
  members: readonly GraphNetworkGroupMember[];
  onListChange: (list: GraphNetworkListSnapshot) => void;
  onOpen: (input: { characterId: string; list: GraphNetworkListSnapshot }) => void;
};

type GraphNetworkMemberRowProps = {
  member: GraphNetworkGroupMember;
  onOpen: () => void;
};

export function GraphNetworkGroupMembers({
  initial,
  kind,
  members,
  onListChange,
  onOpen,
}: GraphNetworkGroupMembersProps) {
  const t = useTranslations("relationships.workspace.networkGroup.members");

  return (
    <GraphNetworkPanelList
      emptyText={t("empty")}
      initial={initial}
      items={members}
      keyOf={(member) => member.node.id}
      namesOf={(member) => [member.node.displayName, member.node.name]}
      onListChange={onListChange}
      preview={null}
      renderItem={(member, row) => (
        <GraphNetworkMemberRow
          member={member}
          onOpen={() => onOpen({ characterId: member.node.id, list: row.snapshot() })}
        />
      )}
      searchLabel={t("search", { kind })}
    />
  );
}

export function GraphNetworkMemberRow({ member, onOpen }: GraphNetworkMemberRowProps) {
  const t = useTranslations("relationships.workspace.networkGroup.members");
  const { node } = member;

  return (
    <button className={NETWORK_PANEL_STYLES.row} onClick={onOpen} type="button">
      <Avatar aria-hidden size="sm">
        {node.displayMedia === null ? null : (
          <AvatarImage alt="" src={node.displayMedia.urls.thumb} />
        )}
        <AvatarFallback>{node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-1 flex-col">
        <TruncatedText className="text-sm font-medium" text={node.displayName} />
        {member.isOffMap ? (
          <span className="text-xs text-muted-foreground">{t("offMap")}</span>
        ) : null}
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}
