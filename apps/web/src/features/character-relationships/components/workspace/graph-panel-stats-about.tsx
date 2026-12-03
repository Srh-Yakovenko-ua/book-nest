"use client";

import {
  type CatalogRelationshipType,
  type CharacterGender,
  getRelationshipTypeCategory,
} from "@app/shared";
import { CircleAlert, Info, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import { useRelationshipRoleLabel } from "../../model/use-relationship-role-label";
import { GraphPersonToneChip } from "./graph-person-relation-chip";

type GraphPanelStatsAboutProps = {
  definitions: readonly GraphPanelStatsDefinition[];
  example: GraphPanelStatsExample;
  partial?: string;
};

type GraphPanelStatsDefinition = {
  icon: LucideIcon;
  term: string;
  text: string;
};

type GraphPanelStatsExample = {
  relationships: readonly { gender?: CharacterGender; type: CatalogRelationshipType }[];
  text: string;
};

export function GraphPanelStatsAbout({ definitions, example, partial }: GraphPanelStatsAboutProps) {
  const t = useTranslations("relationships.workspace.panel.statsAbout");
  const toRoleLabel = useRelationshipRoleLabel();
  const triggerLabel = t(partial === undefined ? "title" : "partialTitle");

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          aria-label={triggerLabel}
          className={cn(
            "absolute top-2 right-2 grid size-3.5 cursor-pointer place-items-center rounded-full outline-none after:absolute after:-inset-2 after:rounded-full group-data-compact/panel:after:-inset-4 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
            partial === undefined ? "text-muted-foreground" : "text-warning",
          )}
          type="button"
        >
          {partial === undefined ? (
            <Info aria-hidden className="size-3.5" />
          ) : (
            <CircleAlert aria-hidden className="size-3.5" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={triggerLabel}
        className="w-72 gap-3 text-sm text-muted-foreground"
        collisionPadding={12}
      >
        <p className="font-sans text-sm font-semibold text-ink">{t("title")}</p>
        {partial === undefined ? null : (
          <p className="flex gap-2 text-foreground">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
            {partial}
          </p>
        )}
        <dl className="flex flex-col gap-2.5">
          {definitions.map(({ icon: Icon, term, text }) => (
            <div className="flex flex-col gap-0.5" key={term}>
              <dt className="flex items-center gap-1.5 font-medium text-foreground">
                <Icon aria-hidden className="size-4 shrink-0 text-primary" />
                {term}
              </dt>
              <dd className="ps-5.5 text-xs">{text}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-2 rounded-lg bg-muted p-2.5 text-xs">
          <p className="font-semibold text-foreground">{t("example")}</p>
          <div className="flex flex-wrap gap-1">
            {example.relationships.map(({ gender, type }) => (
              <GraphPersonToneChip
                key={type}
                label={toRoleLabel({ gender, kind: "type", type }).label}
                tone={getRelationshipTypeCategory(type)}
              />
            ))}
          </div>
          <p>{example.text}</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
