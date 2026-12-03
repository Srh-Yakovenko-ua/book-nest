"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { ChevronRight, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

import type { GenealogyRelativeGroup } from "../../model/workspace/graph-genealogy-relatives";

import { useSpokenRelationshipRoles } from "../../model/use-relationship-role-label";
import { GraphPersonToneChip } from "./graph-person-relation-chip";
import { GraphTreeCharacterHeader } from "./graph-tree-character-details";
import { useGraphTreeLabels } from "./use-graph-tree-labels";

export type GraphGenealogyCollapse = {
  hidden: number;
  isCollapsed: boolean;
  onToggle: () => void;
};

type GraphGenealogyCharacterDetailsProps = {
  anchorName: Nullable<string>;
  collapse: Nullable<GraphGenealogyCollapse>;
  generation: Nullable<number>;
  groups: readonly GenealogyRelativeGroup[];
  isHidden: (characterId: string) => boolean;
  node: CharacterGraphNodeView;
  nodeOf: (characterId: string) => CharacterGraphNodeView | undefined;
  onGoToRelative: (characterId: string) => void;
};

type RelativeGroupProps = Omit<
  GraphGenealogyCharacterDetailsProps,
  "anchorName" | "collapse" | "generation" | "groups"
> & {
  children: ReactNode;
  group: GenealogyRelativeGroup;
};

export function GraphGenealogyCharacterDetails({
  anchorName,
  collapse,
  generation,
  groups,
  ...rowProps
}: GraphGenealogyCharacterDetailsProps) {
  const t = useTranslations("relationships.workspace.tree.panel");
  const tGenealogy = useTranslations("relationships.workspace.genealogy.panel");
  const collapseButton = collapse === null ? null : <CollapseButton collapse={collapse} />;
  const hasChildren = groups.some((group) => group.key === "children");

  return (
    <>
      <GraphTreeCharacterHeader
        anchorName={anchorName}
        generation={generation}
        isRoot={false}
        node={rowProps.node}
        ordinal
        unknownGenerationLabel={tGenealogy("generationUnknown")}
      />
      {groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("noRelatives")}</p>
      ) : (
        groups.map((group) => (
          <RelativeGroup {...rowProps} group={group} key={group.key}>
            {group.key === "children" ? collapseButton : null}
          </RelativeGroup>
        ))
      )}
      {hasChildren ? null : collapseButton}
    </>
  );
}

function CollapseButton({ collapse }: { collapse: GraphGenealogyCollapse }) {
  const t = useTranslations("relationships.workspace.genealogy.panel");

  return (
    <Button
      className="w-full"
      onClick={collapse.onToggle}
      size="sm"
      type="button"
      variant="outline"
    >
      {collapse.isCollapsed ? <ChevronsUpDown aria-hidden /> : <ChevronsDownUp aria-hidden />}
      {collapse.isCollapsed ? t("expand", { count: collapse.hidden }) : t("collapse")}
    </Button>
  );
}

function RelativeGroup({
  children,
  group,
  isHidden,
  node,
  nodeOf,
  onGoToRelative,
}: RelativeGroupProps) {
  const t = useTranslations("relationships.workspace.genealogy");
  const labels = useGraphTreeLabels();
  const toSpokenRoles = useSpokenRelationshipRoles();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1.5">
      <h3 className="font-heading text-base font-semibold text-ink" id={headingId}>
        {t(`panel.groups.${group.key}`, { count: group.relatives.length })}
      </h3>
      <ul className="flex flex-col gap-1.5">
        {group.relatives.map((relative) => {
          const other = nodeOf(relative.otherId);
          if (other === undefined) return null;
          const chips = relative.entries.map((entry) =>
            labels.role({ entry, gender: other.gender, perspectiveId: node.id }),
          );
          const roles = chips.filter(
            (chip, index) => chips.findIndex((first) => first.label === chip.label) === index,
          );
          const hint = roles.find((role) => role.hint !== null)?.hint ?? null;
          const isCollapsed = isHidden(other.id);
          const label = [
            t("panel.openRelative", { name: other.displayName, role: toSpokenRoles(roles) }),
            ...(isCollapsed ? [t("search.collapsed")] : []),
          ].join(", ");
          return (
            <li key={other.id}>
              <button
                aria-label={label}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card px-2.5 py-1.5 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
                onClick={() => onGoToRelative(other.id)}
                type="button"
              >
                <Avatar size="sm">
                  {other.displayMedia === null ? null : (
                    <AvatarImage alt="" src={other.displayMedia.urls.thumb} />
                  )}
                  <AvatarFallback>
                    {other.displayName.trim().charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate text-sm font-medium">{other.displayName}</span>
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="flex min-w-0 flex-wrap gap-1">
                      {roles.map((role) => (
                        <GraphPersonToneChip key={role.label} label={role.label} tone={role.tone} />
                      ))}
                    </span>
                    {isCollapsed ? (
                      <span className="text-xs text-muted-foreground">{t("search.collapsed")}</span>
                    ) : null}
                  </span>
                  {hint === null ? null : (
                    <span className="text-xs break-words text-muted-foreground">{hint}</span>
                  )}
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          );
        })}
      </ul>
      {children}
    </section>
  );
}
