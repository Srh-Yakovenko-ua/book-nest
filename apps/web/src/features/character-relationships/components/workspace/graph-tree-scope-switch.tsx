"use client";

import { useTranslations } from "next-intl";

import { Segmented } from "@/components/ui/segmented";

import type {
  GraphTreeScope,
  GraphWorkspaceParams,
} from "../../model/workspace/graph-workspace-params";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";

import { GRAPH_TREE_SCOPES } from "../../model/workspace/graph-workspace-params";

const TREE_SCOPE_SWITCH = {
  block: "w-full min-w-0",
  id: "graph-tree-scope-switch",
} as const;

type GraphTreeScopeSwitchProps = {
  actions: GraphWorkspaceState["actions"];
  block?: boolean;
  params: GraphWorkspaceParams;
  size?: "toolbar" | "touch";
};

export function GraphTreeScopeSwitch({
  actions,
  block = false,
  params,
  size = "toolbar",
}: GraphTreeScopeSwitchProps) {
  const t = useTranslations("relationships.workspace.treeScope");

  return (
    <div className={block ? TREE_SCOPE_SWITCH.block : undefined} id={TREE_SCOPE_SWITCH.id}>
      <Segmented
        block={block}
        label={t("label")}
        onValueChange={(value) => {
          const treeScope = GRAPH_TREE_SCOPES.find((scope) => scope === value);
          if (treeScope === undefined) return;
          actions.setTreeScope({ characterId: params.characterId, treeScope });
          focusTreeScope(treeScope);
        }}
        options={GRAPH_TREE_SCOPES.map((scope) => ({ label: t(scope), value: scope }))}
        size={size}
        value={params.treeScope}
      />
    </div>
  );
}

function focusTreeScope(treeScope: GraphTreeScope): void {
  requestAnimationFrame(() => {
    document
      .getElementById(TREE_SCOPE_SWITCH.id)
      ?.querySelector<HTMLElement>(`[data-value="${treeScope}"]`)
      ?.focus();
  });
}
