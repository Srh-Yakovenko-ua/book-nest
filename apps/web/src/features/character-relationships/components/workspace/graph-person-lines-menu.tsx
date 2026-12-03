"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";

import { GRAPH_PERSON_LINES } from "../../model/workspace/graph-workspace-params";
import { GRAPH_PERSON_LINE_ICONS } from "./graph-person-lines-switch";

type GraphPersonLinesMenuProps = {
  actions: Pick<GraphWorkspaceState["actions"], "setPersonLines">;
  params: Pick<GraphWorkspaceParams, "lines">;
};

export function GraphPersonLinesMenu({ actions, params }: GraphPersonLinesMenuProps) {
  const t = useTranslations("relationships.workspace.personLines");
  const CurrentIcon = GRAPH_PERSON_LINE_ICONS[params.lines];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={t("trigger", { lines: t(params.lines) })}
          className="h-11 shrink-0 px-3"
          data-graph-person-lines="menu"
          type="button"
          variant="secondary"
        >
          <CurrentIcon aria-hidden className="size-4" />
          {t(params.lines)}
          <ChevronDown aria-hidden className="size-4 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          {t("label")}
          <span className="max-w-56 text-xs font-normal text-muted-foreground">{t("hint")}</span>
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          onValueChange={(next) => {
            const lines = GRAPH_PERSON_LINES.find((option) => option === next);
            if (lines !== undefined) actions.setPersonLines(lines);
          }}
          value={params.lines}
        >
          {GRAPH_PERSON_LINES.map((option) => {
            const Icon = GRAPH_PERSON_LINE_ICONS[option];
            return (
              <DropdownMenuRadioItem className="min-h-11 gap-2 pl-2" key={option} value={option}>
                <Icon aria-hidden />
                {t(option)}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
