"use client";

import { X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type {
  NetworkBlockedTarget,
  NetworkFilterKind,
} from "../../model/workspace/graph-network-filters";
import type { GraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import type { GraphSceneSelectionKind } from "./graph-scene-context";

import { GRAPH_NOTICE_ROW } from "./graph-notice-row";
import { GraphSceneStatus } from "./graph-scene-status";

export type GraphNetworkNotice =
  | {
      filters: readonly NetworkFilterKind[];
      kind: "blocked";
      name: string;
      target: NetworkBlockedTarget["kind"];
    }
  | { kind: "focusMissing" }
  | { kind: "layoutStale" }
  | { kind: "staleSelection"; selection: GraphSceneSelectionKind };

export type GraphNetworkNoticeKind = GraphNetworkNotice["kind"];

type GraphNetworkNoticesProps = {
  notices: readonly GraphNetworkNotice[];
  onConfirmOverwrite: () => void;
  onDismiss: (kind: GraphNetworkNoticeKind) => void;
  onDismissOverwrite: () => void;
  onResetBlocked: () => void;
  onResetFilters: () => void;
  pendingOverwrite: boolean;
  presentation: GraphWorkspacePresentation;
};

export function GraphNetworkNotices({
  notices,
  onConfirmOverwrite,
  onDismiss,
  onDismissOverwrite,
  onResetBlocked,
  onResetFilters,
  pendingOverwrite,
  presentation,
}: GraphNetworkNoticesProps) {
  const t = useTranslations("relationships.workspace");
  const hasVisibleNotice =
    presentation.notices.length > 0 || notices.length > 0 || pendingOverwrite;

  return (
    <div className={cn("flex flex-col gap-2", !hasVisibleNotice && "sr-only")}>
      <div aria-live="polite" className={cn(presentation.notices.length === 0 && "sr-only")}>
        <GraphSceneStatus
          empty={null}
          notices={presentation.notices}
          onResetFilters={onResetFilters}
        />
      </div>
      <div
        aria-live="polite"
        className={cn("flex flex-col gap-2", notices.length === 0 && "sr-only")}
      >
        {notices.map((notice) => (
          <div className={GRAPH_NOTICE_ROW} key={notice.kind}>
            <span className="min-w-0 flex-1">
              <NoticeText notice={notice} />
            </span>
            {notice.kind === "blocked" ? (
              <ResetBlockedButton notice={notice} onReset={onResetBlocked} />
            ) : null}
            <Button
              aria-label={t("network.notices.dismiss")}
              onClick={() => onDismiss(notice.kind)}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <X aria-hidden />
            </Button>
          </div>
        ))}
      </div>
      {pendingOverwrite ? (
        <div className={GRAPH_NOTICE_ROW} role="alert">
          <span>{t("canvas.overwrite")}</span>
          <Button onClick={onConfirmOverwrite} size="sm" type="button">
            {t("canvas.confirmOverwrite")}
          </Button>
          <Button onClick={onDismissOverwrite} size="sm" type="button" variant="ghost">
            {t("canvas.cancelOverwrite")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function NoticeText({ notice }: { notice: GraphNetworkNotice }) {
  const t = useTranslations("relationships.workspace.network.notices");
  const toFilterList = useBlockedFilterList();
  switch (notice.kind) {
    case "blocked":
      return t("blocked", {
        filters: toFilterList(notice.filters),
        name: notice.name,
        target: notice.target,
      });
    case "focusMissing":
      return t("focusMissing");
    case "layoutStale":
      return t("layoutStale");
    case "staleSelection":
      return t(`staleSelection.${notice.selection}`);
    default:
      return assertNever(notice);
  }
}

function ResetBlockedButton({
  notice,
  onReset,
}: {
  notice: Extract<GraphNetworkNotice, { kind: "blocked" }>;
  onReset: () => void;
}) {
  const t = useTranslations("relationships.workspace.network.notices");
  const toFilterList = useBlockedFilterList();
  const action = t("resetBlocked", { count: notice.filters.length });

  return (
    <Button
      aria-label={t("resetBlockedLabel", {
        action,
        filters: toFilterList(notice.filters),
        name: notice.name,
        target: notice.target,
      })}
      autoFocus
      onClick={onReset}
      size="sm"
      type="button"
      variant="outline"
    >
      {action}
    </Button>
  );
}

function useBlockedFilterList(): (filters: readonly NetworkFilterKind[]) => string {
  const t = useTranslations("relationships.workspace.network.notices.blockedFilters");
  const format = useFormatter();
  return (filters) =>
    format.list(
      filters.map((filter) => t(filter)),
      { type: "conjunction" },
    );
}
