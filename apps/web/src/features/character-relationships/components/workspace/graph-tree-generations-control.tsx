"use client";

import { ChevronDown, GitFork } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";

import { GraphToolbarPickedValue } from "./graph-toolbar-picked-value";

const GENERATIONS = {
  choice:
    "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 font-normal text-foreground hover:bg-muted sm:min-h-10",
  collisionPadding: 16,
  directions: {
    ancestors: {
      choices: [
        { label: "options.ancestors.parents", value: 1 },
        { label: "options.ancestors.grandparents", value: 2 },
        { label: "options.ancestors.greatGrandparents", value: 3 },
      ],
      field: "treeUp",
      label: "ancestors",
    },
    descendants: {
      choices: [
        { label: "options.descendants.children", value: 1 },
        { label: "options.descendants.grandchildren", value: 2 },
        { label: "options.descendants.greatGrandchildren", value: 3 },
      ],
      field: "treeDown",
      label: "descendants",
    },
  },
  trigger: {
    base: "justify-between gap-2 px-3 py-0 font-normal",
    compact: "h-11 w-full",
    regular: "h-10",
  },
} as const;

type GenerationsDirection = (typeof GENERATIONS.directions)[keyof typeof GENERATIONS.directions];

type GenerationsRowProps = GenerationsState & { direction: GenerationsDirection };

type GenerationsState = {
  actions: GraphWorkspaceState["actions"];
  params: GraphWorkspaceParams;
};

type GraphTreeGenerationsControlProps = GenerationsState & { compact: boolean };

export function GraphTreeGenerationsControl({
  actions,
  compact,
  params,
}: GraphTreeGenerationsControlProps) {
  const t = useTranslations("relationships.workspace.generations");
  const titleId = useId();
  const hintId = useId();
  const value = t("value", { down: params.treeDown, up: params.treeUp });
  const layout = compact ? "compact" : "regular";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          aria-label={t("triggerName", { value })}
          className={cn(GENERATIONS.trigger.base, GENERATIONS.trigger[layout])}
          type="button"
          variant="outline"
        >
          <GraphToolbarPickedValue
            caption={t("caption")}
            icon={GitFork}
            name={value}
            tone="neutral"
          />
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
  const rowId = useId();
  const headingId = useId();
  const { field } = direction;

  return (
    <div className="flex flex-col gap-2">
      <span className="font-heading text-base font-semibold text-ink" id={headingId}>
        {t(direction.label)}
      </span>
      <RadioGroup
        aria-labelledby={headingId}
        className="gap-1"
        onValueChange={(value) => {
          const choice = direction.choices.find((entry) => String(entry.value) === value);
          if (choice === undefined) return;
          actions.setGenerations({
            treeDown: field === "treeDown" ? choice.value : params.treeDown,
            treeUp: field === "treeUp" ? choice.value : params.treeUp,
          });
        }}
        value={String(params[field])}
      >
        {direction.choices.map((choice) => {
          const choiceId = `${rowId}-${choice.value}`;
          return (
            <Label className={GENERATIONS.choice} htmlFor={choiceId} key={choice.value}>
              <RadioGroupItem id={choiceId} value={String(choice.value)} />
              {t(choice.label)}
            </Label>
          );
        })}
      </RadioGroup>
    </div>
  );
}
