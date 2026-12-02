"use client";

import { useTranslations } from "next-intl";

import { Segmented } from "@/components/ui/segmented";

import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";

import { GRAPH_PERSON_MODES } from "../../model/workspace/graph-workspace-params";

type GraphPersonModeSwitchProps = {
  actions: Pick<GraphWorkspaceState["actions"], "setPersonMode">;
  block: boolean;
  params: Pick<GraphWorkspaceParams, "personMode">;
  size: "toolbar" | "touch";
};

export function GraphPersonModeSwitch({
  actions,
  block,
  params,
  size,
}: GraphPersonModeSwitchProps) {
  const t = useTranslations("relationships.workspace.personMode");

  return (
    <Segmented
      block={block}
      label={t("label")}
      onValueChange={(next) => {
        const personMode = GRAPH_PERSON_MODES.find((mode) => mode === next);
        if (personMode !== undefined) actions.setPersonMode(personMode);
      }}
      options={GRAPH_PERSON_MODES.map((mode) => ({ label: t(mode), value: mode }))}
      size={size}
      value={params.personMode}
    />
  );
}
