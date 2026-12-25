"use client";

import type { Nullable } from "@app/shared";

import { ChevronRight, MapIcon, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Button } from "@/components/ui/button";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";
import type { GraphNetworkListSnapshot } from "../../model/workspace/graph-network-panel-memory";
import type {
  GraphNetworkGroupRelated,
  GraphNetworkOpenAggregate,
} from "./graph-network-group-links";
import type { GraphNetworkGroupMember } from "./graph-network-group-members";

import { GraphNetworkGroupLinks } from "./graph-network-group-links";
import { GraphNetworkMemberRow } from "./graph-network-group-members";
import { NETWORK_PANEL_STYLES } from "./graph-network-panel-styles";

const GROUP_SUMMARY = {
  members: 3,
  related: 3,
} as const;

type GraphNetworkGroupSummaryProps = {
  isPartial: boolean;
  kind: NetworkBucketLabel["kind"];
  members: readonly GraphNetworkGroupMember[];
  name: string;
  onOpenAggregate: GraphNetworkOpenAggregate;
  onOpenMap: () => void;
  onOpenMembers: () => void;
  onPickCharacter: (characterId: string) => void;
  related: GraphNetworkGroupRelated;
  restored: Nullable<GraphNetworkListSnapshot>;
};

export function GraphNetworkGroupSummary({
  isPartial,
  kind,
  members,
  name,
  onOpenAggregate,
  onOpenMap,
  onOpenMembers,
  onPickCharacter,
  related,
  restored,
}: GraphNetworkGroupSummaryProps) {
  const t = useTranslations("relationships.workspace.networkGroup");
  const membersTitleId = useId();
  const isUngrouped = kind === "ungrouped";

  return (
    <>
      <Button className="w-full" onClick={onOpenMap} size="card" type="button">
        {isUngrouped ? <UsersRound aria-hidden /> : <MapIcon aria-hidden />}
        {isUngrouped ? t("viewMembers") : t("openMap")}
      </Button>
      <section aria-labelledby={membersTitleId} className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="min-w-0 font-sans text-base font-semibold text-ink" id={membersTitleId}>
            {t("members.title")}
          </h3>
          <Button
            aria-label={t("members.allLabel", { count: members.length, kind, name })}
            className="shrink-0"
            onClick={onOpenMembers}
            size="sm"
            type="button"
            variant="link"
          >
            {t("members.all", { count: members.length })}
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <ul className={NETWORK_PANEL_STYLES.rowParts.list}>
          {members.slice(0, GROUP_SUMMARY.members).map((member) => (
            <li className="min-w-0" key={member.node.id}>
              <GraphNetworkMemberRow
                member={member}
                onOpen={() => onPickCharacter(member.node.id)}
              />
            </li>
          ))}
        </ul>
      </section>
      <GraphNetworkGroupLinks
        initial={restored}
        isPartial={isPartial}
        kind={kind}
        onOpen={onOpenAggregate}
        preview={GROUP_SUMMARY.related}
        related={related}
        title={t("related.title")}
      />
    </>
  );
}
