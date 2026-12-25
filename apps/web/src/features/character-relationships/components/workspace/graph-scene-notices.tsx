"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

import type { GraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";

import { GraphSceneStatus } from "./graph-scene-status";

type GraphSceneNoticesProps = {
  empty: GraphWorkspacePresentation["empty"];
  notices: GraphWorkspacePresentation["notices"];
  onConfirmOverwrite: () => void;
  onDismissOverwrite: () => void;
  onResetFilters: () => void;
  pendingOverwrite: boolean;
};

export function GraphSceneNotices({
  empty,
  notices,
  onConfirmOverwrite,
  onDismissOverwrite,
  onResetFilters,
  pendingOverwrite,
}: GraphSceneNoticesProps) {
  const t = useTranslations("relationships.workspace");

  return (
    <>
      <GraphSceneStatus empty={empty} notices={notices} onResetFilters={onResetFilters} />
      {pendingOverwrite ? (
        <div
          className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted px-3 py-2 text-sm max-sm:gap-y-3"
          role="alert"
        >
          <span>{t("canvas.overwrite")}</span>
          <Button onClick={onConfirmOverwrite} size="sm" type="button">
            {t("canvas.confirmOverwrite")}
          </Button>
          <Button onClick={onDismissOverwrite} size="sm" type="button" variant="ghost">
            {t("canvas.cancelOverwrite")}
          </Button>
        </div>
      ) : null}
    </>
  );
}
