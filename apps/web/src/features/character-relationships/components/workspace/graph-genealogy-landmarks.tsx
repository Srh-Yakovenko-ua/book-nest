"use client";

import { Panel, useStore } from "@xyflow/react";
import { useTranslations } from "next-intl";

import { toGenealogyZoomLevel } from "../../model/workspace/graph-genealogy-camera";
import { GraphGenealogyBranchDot } from "./graph-genealogy-branch-dot";
import { useGraphTreeScene } from "./graph-tree-scene-context";

const GENEALOGY_LANDMARKS = {
  jump: "flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card/95 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-foreground shadow-soft outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
} as const;

export function GraphGenealogyLandmarks() {
  const t = useTranslations("relationships.workspace.genealogy.landmarks");
  const { cover, genealogy } = useGraphTreeScene();
  const isOverview = useStore((state) => toGenealogyZoomLevel(state.transform[2]) === "overview");
  if (genealogy === null || !isOverview || genealogy.landmarks.length === 0) return null;
  const centered = { left: `calc(${cover.left}px + (100% - ${cover.left + cover.right}px) / 2)` };

  return (
    <Panel className="w-max max-w-64 sm:max-w-xl" position="top-center" style={centered}>
      <nav aria-label={t("label")}>
        <ul className="flex flex-wrap justify-center gap-1.5">
          {genealogy.landmarks.map((branch) => (
            <li key={branch.id}>
              <button
                aria-label={t("jump", { name: branch.label })}
                className={GENEALOGY_LANDMARKS.jump}
                onClick={() => genealogy.onFrameBranch(branch.id)}
                type="button"
              >
                <GraphGenealogyBranchDot tone={branch.tone} />
                {branch.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </Panel>
  );
}
