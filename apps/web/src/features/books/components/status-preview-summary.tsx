"use client";

import type { BulkActionDetailCode, BulkStatusPreviewItem } from "@app/shared";

import { useTranslations } from "next-intl";

import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";

import type { StatusPreviewQuery } from "../api/use-status-preview";

export function StatusPreviewSummary({
  preview,
}: {
  preview: Pick<
    StatusPreviewQuery,
    "data" | "fetchStatus" | "isError" | "isFetching" | "isPending" | "refetch"
  >;
}) {
  return (
    <div aria-live="polite" className="flex flex-col gap-2 text-sm text-muted-foreground">
      <StatusPreviewContent preview={preview} />
    </div>
  );
}

function blockedCounts(items: readonly BulkStatusPreviewItem[]) {
  const counts = new Map<BulkActionDetailCode, number>();
  for (const item of items) {
    if (item.status !== "blocked") continue;
    counts.set(item.detailCode, (counts.get(item.detailCode) ?? 0) + 1);
  }
  return [...counts];
}

function StatusPreviewContent({ preview }: Parameters<typeof StatusPreviewSummary>[0]) {
  const t = useTranslations("common.bulkSelection.form");
  const tBulk = useTranslations("books.library.bulk");
  const { data, isError, isFetching, isPending } = preview;

  if (isPending && preview.fetchStatus === "idle") return null;

  if (isFetching) {
    return (
      <p className="flex items-center gap-2">
        <Spinner />
        {t("checking")}
      </p>
    );
  }

  if (isError || data === undefined) {
    return (
      <>
        <p className="text-error" role="alert">
          {t("rejected")}
        </p>
        <Button
          className="min-h-11 self-start"
          onClick={() => void preview.refetch()}
          size="sm"
          type="button"
          variant="outline"
        >
          {t("retryPreview")}
        </Button>
      </>
    );
  }

  const { items } = data;
  const countOf = (status: BulkStatusPreviewItem["status"]) =>
    items.filter((item) => item.status === status).length;
  const already = countOf("already");
  const blocked = countOf("blocked");
  const ready = countOf("ready");
  const unavailable = countOf("unavailable");
  const hasImpacts = items.some((item) => item.status === "ready" && item.impacts.length > 0);

  return (
    <>
      {already === items.length ? (
        <p className="font-medium text-foreground">{tBulk("allAlready")}</p>
      ) : (
        <p className="font-medium text-foreground">
          {ready === 0 ? tBulk("noEligible") : t("eligible", { count: ready, total: items.length })}
        </p>
      )}
      {already > 0 && already < items.length ? <p>{t("already", { count: already })}</p> : null}
      {blocked > 0 ? (
        <div className="flex flex-col gap-1 rounded-lg bg-warning-soft px-3 py-2 text-warning">
          <p className="font-medium">{t("blocked", { count: blocked })}</p>
          <ul className="flex flex-col gap-0.5">
            {blockedCounts(items).map(([code, count]) => (
              <li className="flex justify-between gap-3" key={code}>
                <span className="min-w-0 wrap-break-word">{tBulk(`reasons.${code}`)}</span>
                <span className="tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {unavailable > 0 ? <p>{t("unavailable", { count: unavailable })}</p> : null}
      {hasImpacts ? <p>{tBulk("readingConsequences")}</p> : null}
    </>
  );
}
