"use client";

import { FAMILY_TREE_GENERATIONS } from "@app/shared";
import { ChevronDown, GitFork } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Segmented } from "@/components/ui/segmented";
import { Separator } from "@/components/ui/separator";

import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

const GENERATIONS = {
  collisionPadding: 16,
  directions: {
    ancestors: {
      field: "treeUp",
      groupLabel: "ancestorsLabel",
      label: "ancestors",
      scale: [
        "scale.ancestors.parents",
        "scale.ancestors.grandparents",
        "scale.ancestors.greatGrandparents",
      ],
    },
    descendants: {
      field: "treeDown",
      groupLabel: "descendantsLabel",
      label: "descendants",
      scale: [
        "scale.descendants.children",
        "scale.descendants.grandchildren",
        "scale.descendants.greatGrandchildren",
      ],
    },
  },
  options: Array.from(
    { length: FAMILY_TREE_GENERATIONS.max - FAMILY_TREE_GENERATIONS.min + 1 },
    (_, index) => String(FAMILY_TREE_GENERATIONS.min + index),
  ),
} as const;

type GenerationsDirection = (typeof GENERATIONS.directions)[keyof typeof GENERATIONS.directions];

type GenerationsRowProps = GenerationsState & { direction: GenerationsDirection };

type GenerationsState = {
  actions: GraphWorkspaceState["actions"];
  params: GraphWorkspaceParams;
};

type GraphTreeGenerationsControlProps = GenerationsState & { widthClass: WorkspaceWidthClass };

export function GraphTreeGenerationsControl({
  actions,
  params,
  widthClass,
}: GraphTreeGenerationsControlProps) {
  const t = useTranslations("relationships.workspace.generations");
  const titleId = useId();
  const hintId = useId();
  const triggerText = t("trigger", { down: params.treeDown, up: params.treeUp });
  const isCompact = widthClass === "compact";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          aria-label={isCompact ? triggerText : undefined}
          className="h-10"
          type="button"
          variant="outline"
        >
          <GitFork aria-hidden className="size-4" />
          {isCompact ? t("label") : triggerText}
          <ChevronDown
            aria-hidden
            className="size-4 text-muted-foreground transition-transform group-data-[state=open]/button:rotate-180 motion-reduce:transition-none"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-describedby={hintId}
        aria-labelledby={titleId}
        className="w-80 max-w-(--radix-popover-content-available-width) gap-4 p-4"
        collisionPadding={GENERATIONS.collisionPadding}
      >
        <PopoverHeader className="gap-1">
          <PopoverTitle className="text-lg leading-tight font-semibold text-ink" id={titleId}>
            {t("title")}
          </PopoverTitle>
          <PopoverDescription id={hintId}>{t("hint")}</PopoverDescription>
        </PopoverHeader>
        <GenerationsRow
          actions={actions}
          direction={GENERATIONS.directions.ancestors}
          params={params}
        />
        <Separator />
        <GenerationsRow
          actions={actions}
          direction={GENERATIONS.directions.descendants}
          params={params}
        />
      </PopoverContent>
    </Popover>
  );
}

function GenerationsRow({ actions, direction, params }: GenerationsRowProps) {
  const t = useTranslations("relationships.workspace.generations");
  const scaleId = useId();
  const { field } = direction;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span aria-hidden className="font-heading text-base font-semibold text-ink">
          {t(direction.label)}
        </span>
        <Segmented
          aria-describedby={scaleId}
          label={t(direction.groupLabel)}
          onValueChange={(value) =>
            actions.setGenerations({
              treeDown: field === "treeDown" ? Number(value) : params.treeDown,
              treeUp: field === "treeUp" ? Number(value) : params.treeUp,
            })
          }
          options={GENERATIONS.options.map((count) => ({ label: count, value: count }))}
          value={String(params[field])}
        />
      </div>
      <ul aria-hidden className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        {direction.scale.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ul>
      <span className="sr-only" id={scaleId}>
        {direction.scale.map((key) => t(key)).join(" · ")}
      </span>
    </div>
  );
}
