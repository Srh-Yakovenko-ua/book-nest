"use client";

import type { BulkRestorePreviewItem } from "@app/shared";

import { useTranslations } from "next-intl";

import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";

import type { BookRestorePreviewQuery } from "../api/use-book-restore-preview";

type RestorePreviewSummaryProps = {
  preview: Pick<
    BookRestorePreviewQuery,
    "data" | "fetchStatus" | "isError" | "isFetching" | "isPending" | "refetch"
  >;
};

export function RestorePreviewSummary({ preview }: RestorePreviewSummaryProps) {
  return (
    <div aria-live="polite" className="flex flex-col gap-3 text-sm text-muted-foreground">
      <RestorePreviewContent preview={preview} />
    </div>
  );
}

function RestorePreviewContent({ preview }: RestorePreviewSummaryProps) {
  const t = useTranslations("trash.bulkRestore");
  const tForm = useTranslations("common.bulkSelection.form");
  const tFailure = useTranslations("trash.rowFailure");
  const { data, isError, isFetching, isPending } = preview;

  if (isPending && preview.fetchStatus === "idle") return null;

  if (isFetching) {
    return (
      <p className="flex items-center gap-2">
        <Spinner />
        {tForm("checking")}
      </p>
    );
  }

  if (isError || data === undefined) {
    return (
      <>
        <p className="text-error" role="alert">
          {tForm("rejected")}
        </p>
        <Button
          className="min-h-11 self-start"
          onClick={() => void preview.refetch()}
          size="sm"
          type="button"
          variant="outline"
        >
          {tForm("retryPreview")}
        </Button>
      </>
    );
  }

  const { items } = data;
  const readyCount = items.filter(({ status }) => status === "ready").length;
  const unavailableCount = items.filter(({ status }) => status === "unavailable").length;
  const alreadyActive = titlesWith({ items, status: "already_active" });
  const changedRecord = titlesWith({ items, status: "stale_version" });
  const blocked = titlesWith({ items, status: "blocked" });

  return (
    <>
      <p className="font-medium text-foreground">
        {readyCount === 0
          ? t("nothingReady")
          : t("ready", { count: readyCount, total: items.length })}
      </p>
      <TitleGroup
        label={t("alreadyActive", { count: alreadyActive.length })}
        titles={alreadyActive}
      />
      <TitleGroup
        label={t("changedRecord", { count: changedRecord.length })}
        reason={t("stale")}
        titles={changedRecord}
      />
      <TitleGroup
        label={tForm("blocked", { count: blocked.length })}
        reason={tFailure("conflict.seriesSlot")}
        titles={blocked}
      />
      {unavailableCount > 0 ? <p>{tForm("unavailable", { count: unavailableCount })}</p> : null}
    </>
  );
}

function TitleGroup({
  label,
  reason,
  titles,
}: {
  label: string;
  reason?: string;
  titles: readonly { id: string; title: string }[];
}) {
  if (titles.length === 0) return null;

  return (
    <section className="flex flex-col gap-1 rounded-lg bg-secondary/50 px-3 py-2">
      <h3 className="font-sans font-medium text-foreground">{label}</h3>
      {reason === undefined ? null : <p>{reason}</p>}
      <ul className="flex flex-col gap-0.5">
        {titles.map(({ id, title }) => (
          <li className="wrap-anywhere text-foreground" key={id}>
            {title}
          </li>
        ))}
      </ul>
    </section>
  );
}

function titlesWith({
  items,
  status,
}: {
  items: readonly BulkRestorePreviewItem[];
  status: "already_active" | "blocked" | "stale_version";
}) {
  return items.flatMap((item) =>
    item.status === status ? [{ id: item.bookId, title: item.title }] : [],
  );
}
