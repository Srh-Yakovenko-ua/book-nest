"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

import { TruncatedText } from "@/components/truncated-text";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";
import type { GraphNetworkListSnapshot } from "../../model/workspace/graph-network-panel-memory";
import type { GraphNetworkListControls } from "./graph-network-panel-list";

import { GraphNetworkPanelList } from "./graph-network-panel-list";
import { NETWORK_PANEL_STYLES } from "./graph-network-panel-styles";

export type GraphNetworkGroupMember = {
  isOffMap: boolean;
  node: CharacterGraphNodeView;
};

type GraphNetworkGroupMembersProps = {
  controls?: GraphNetworkListControls;
  initial: Nullable<GraphNetworkListSnapshot>;
  isPartial: boolean;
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
  controls,
  initial,
  isPartial,
  kind,
  members,
  onListChange,
  onOpen,
}: GraphNetworkGroupMembersProps) {
  const t = useTranslations("relationships.workspace.networkGroup.members");

  return (
    <GraphNetworkPanelList
      controls={controls}
      emptyText={t("empty")}
      initial={initial}
      isPartial={isPartial}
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
      unit="characters"
    />
  );
}

export function GraphNetworkMemberRow({ member, onOpen }: GraphNetworkMemberRowProps) {
  const t = useTranslations("relationships.workspace.networkGroup.members");
  const { node } = member;

  return (
    <button className={NETWORK_PANEL_STYLES.row} onClick={onOpen} type="button">
      <Avatar aria-hidden>
        {node.displayMedia === null ? null : (
          <AvatarImage alt="" src={node.displayMedia.urls.thumb} />
        )}
        <AvatarFallback>{node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className={NETWORK_PANEL_STYLES.rowParts.body}>
        <TruncatedText
          className={NETWORK_PANEL_STYLES.rowParts.name}
          lines={2}
          text={node.displayName}
        />
        {member.isOffMap ? (
          <span className={NETWORK_PANEL_STYLES.rowParts.context}>{t("offMap")}</span>
        ) : null}
      </span>
      <ChevronRight aria-hidden className={NETWORK_PANEL_STYLES.rowParts.chevron} />
    </button>
  );
}
