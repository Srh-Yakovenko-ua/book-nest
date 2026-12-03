"use client";

import type { LucideIcon } from "lucide-react";

import { Network, Waypoints } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { TooltipHint } from "@/components/tooltip-hint";
import { Segmented } from "@/components/ui/segmented";

import type {
  GraphPersonLines,
  GraphWorkspaceParams,
} from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";

import { GRAPH_PERSON_LINES } from "../../model/workspace/graph-workspace-params";

export const GRAPH_PERSON_LINE_ICONS = {
  all: Waypoints,
  primary: Network,
} as const satisfies Record<GraphPersonLines, LucideIcon>;

type GraphPersonLinesSwitchProps = {
  actions: Pick<GraphWorkspaceState["actions"], "setPersonLines">;
  params: Pick<GraphWorkspaceParams, "lines">;
};

export function GraphPersonLinesSwitch({ actions, params }: GraphPersonLinesSwitchProps) {
  const t = useTranslations("relationships.workspace.personLines");
  const hintId = useId();

  return (
    <TooltipHint label={t("hint")} side="bottom">
      <div className="flex shrink-0" data-graph-person-lines="switch">
        <span className="sr-only" id={hintId}>
          {t("hint")}
        </span>
        <Segmented
          aria-describedby={hintId}
          label={t("label")}
          onValueChange={(next) => {
            const lines = GRAPH_PERSON_LINES.find((option) => option === next);
            if (lines !== undefined) actions.setPersonLines(lines);
          }}
          options={GRAPH_PERSON_LINES.map((option) => {
            const Icon = GRAPH_PERSON_LINE_ICONS[option];
            return { icon: <Icon aria-hidden />, label: t(option), value: option };
          })}
          size="toolbar"
          value={params.lines}
        />
      </div>
    </TooltipHint>
  );
}
