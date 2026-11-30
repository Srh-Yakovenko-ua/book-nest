"use client";

import type { Nullable } from "@app/shared";

import { LayoutGrid, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type { GraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import type { GraphSceneSelectionKind } from "./graph-scene-context";

import { getBookCharactersListPath } from "../../model/workspace/graph-workspace-routes";
import { GraphSceneStatus } from "./graph-scene-status";

const NETWORK_NOTICES = {
  actionable: ["importanceUnknown", "networkUnlinked"],
  row: "flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm",
} as const;

export type GraphNetworkNotice =
  | { kind: "blocked"; name: string }
  | { kind: "focusMissing" }
  | { kind: "groupFiltered" }
  | { kind: "layoutStale" }
  | { kind: "staleSelection"; selection: GraphSceneSelectionKind };

export type GraphNetworkNoticeKind = GraphNetworkNotice["kind"];

type GraphNetworkNoticesProps = {
  bookId: string;
  hasActiveFilters: boolean;
  notices: readonly GraphNetworkNotice[];
  onConfirmOverwrite: () => void;
  onDismiss: (kind: GraphNetworkNoticeKind) => void;
  onDismissOverwrite: () => void;
  onOpenMapView: Nullable<() => void>;
  onResetBlocked: () => void;
  onResetFilters: () => void;
  pendingOverwrite: boolean;
  presentation: GraphWorkspacePresentation;
};

export function GraphNetworkNotices({
  bookId,
  hasActiveFilters,
  notices,
  onConfirmOverwrite,
  onDismiss,
  onDismissOverwrite,
  onOpenMapView,
  onResetBlocked,
  onResetFilters,
  pendingOverwrite,
  presentation,
}: GraphNetworkNoticesProps) {
  const t = useTranslations("relationships.workspace");
  const plainNotices = presentation.notices.filter(
    (notice) => !NETWORK_NOTICES.actionable.some((actionable) => actionable === notice),
  );
  const isImportanceUnknown = presentation.notices.includes("importanceUnknown");
  const isUnlinked = presentation.notices.includes("networkUnlinked");
  const hasVisibleNotice =
    plainNotices.length > 0 ||
    isImportanceUnknown ||
    isUnlinked ||
    notices.length > 0 ||
    pendingOverwrite;

  return (
    <div className={cn("flex flex-col gap-2", !hasVisibleNotice && "sr-only")}>
      <GraphSceneStatus empty={null} notices={plainNotices} onResetFilters={onResetFilters} />
      {isUnlinked ? (
        <div className={NETWORK_NOTICES.row} role="status">
          <span className="min-w-0 flex-1">
            <span className="font-medium">
              {hasActiveFilters
                ? t("network.states.filtered.title")
                : t("network.states.noLinks.title")}
            </span>{" "}
            <span className="text-muted-foreground">
              {hasActiveFilters
                ? t("network.states.filtered.description")
                : t("notices.networkUnlinked")}
            </span>
          </span>
          {hasActiveFilters ? (
            <Button onClick={onResetFilters} size="sm" type="button" variant="outline">
              {t("network.states.filtered.action")}
            </Button>
          ) : (
            <Button asChild size="sm" variant="outline">
              <Link href={getBookCharactersListPath(bookId)}>
                {t("network.states.noLinks.action")}
              </Link>
            </Button>
          )}
        </div>
      ) : null}
      {isImportanceUnknown ? (
        <div className={NETWORK_NOTICES.row}>
          <span className="min-w-0 flex-1">{t("notices.importanceUnknown")}</span>
          {onOpenMapView === null ? null : (
            <Button onClick={onOpenMapView} size="sm" type="button" variant="outline">
              <LayoutGrid aria-hidden />
              {t("network.notices.mapView")}
            </Button>
          )}
        </div>
      ) : null}
      <div
        aria-live="polite"
        className={cn("flex flex-col gap-2", notices.length === 0 && "sr-only")}
      >
        {notices.map((notice) => (
          <div className={NETWORK_NOTICES.row} key={notice.kind}>
            <span className="min-w-0 flex-1">
              <NoticeText notice={notice} />
            </span>
            {notice.kind === "blocked" ? (
              <Button
                aria-label={t("network.notices.resetBlockedLabel", { name: notice.name })}
                autoFocus
                onClick={onResetBlocked}
                size="sm"
                type="button"
                variant="outline"
              >
                {t("network.notices.resetBlocked")}
              </Button>
            ) : null}
            {notice.kind === "groupFiltered" ? (
              <Button onClick={onResetFilters} size="sm" type="button" variant="outline">
                {t("filters.reset")}
              </Button>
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
        <div className={NETWORK_NOTICES.row} role="alert">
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
  switch (notice.kind) {
    case "blocked":
      return t("blocked");
    case "focusMissing":
      return t("focusMissing");
    case "groupFiltered":
      return t("groupFiltered");
    case "layoutStale":
      return t("layoutStale");
    case "staleSelection":
      return t(`staleSelection.${notice.selection}`);
    default:
      return assertNever(notice);
  }
}
