"use client";

import type { BookDeleteEligibility } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";
import { UiIcon } from "@/components/icons";
import { useDialogReturnFocus } from "@/hooks/use-dialog-return-focus";

import type { BookDeleteConsent, BulkDeleteOutcome, NotDeletedReason } from "../model/book-delete";
import type { KnownBook } from "../model/known-book";

import { useBookDeletePreview } from "../api/use-book-delete-preview";
import { eligibleBookIds, notDeletedReasonsOf } from "../model/book-delete";
import { BookDeleteConsequences } from "./book-delete-consequences";

type DeleteBooksDialogProps = {
  bookIds: readonly string[];
  knownBooks: ReadonlyMap<string, KnownBook>;
  onClose: () => void;
  onConfirm: (consent: BookDeleteConsent) => Promise<BulkDeleteOutcome>;
};

const EXCLUDED_ROW_LIMIT = 5;

const REASON_KEY = {
  activeDelivery: "feedback.reasons.activeDelivery",
  activeLoan: "feedback.reasons.activeLoan",
  alreadyTrashed: "feedback.reasons.alreadyTrashed",
  unavailable: "feedback.reasons.unavailable",
} as const satisfies Record<NotDeletedReason, string>;

export function DeleteBooksDialog({
  bookIds,
  knownBooks,
  onClose,
  onConfirm,
}: DeleteBooksDialogProps) {
  const t = useTranslations("books.deleteConfirm.bulk");
  const tCommon = useTranslations("common");
  const returnFocus = useDialogReturnFocus({ open: true });
  const preview = useBookDeletePreview({ bookIds, enabled: true });
  const [submission, setSubmission] = useState<"failed" | "idle" | "submitting">("idle");

  const items = preview.data?.items;
  const eligibleIds = items === undefined ? [] : eligibleBookIds(items);
  const phase = currentPhase();
  const nothingEligible = phase.kind === "blocked";

  function currentPhase(): ConfirmationPhase {
    if (submission === "submitting") return { kind: "pending" };
    if (preview.isFetching || preview.isPending) return { kind: "preview-loading" };
    if (preview.isError) {
      return { kind: "preview-error", onRetryPreview: () => void preview.refetch() };
    }
    if (eligibleIds.length === 0) return { kind: "blocked" };
    if (submission === "failed") return { kind: "error", message: t("error") };
    return { kind: "ready" };
  }

  async function confirmDelete() {
    if (items === undefined || eligibleIds.length === 0) return;
    setSubmission("submitting");
    const outcome = await onConfirm({ preview: items });
    if (outcome === "rejected") {
      setSubmission("failed");
      return;
    }
    setSubmission("idle");
    onClose();
  }

  return (
    <DestructiveConfirmation
      canConfirm={eligibleIds.length > 0}
      confirmLabel={t("confirm", { count: eligibleIds.length })}
      description={nothingEligible ? t("blockedDescription") : t("description")}
      onCloseAutoFocus={returnFocus}
      onConfirm={confirmDelete}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
      pendingLabel={tCommon("pending.deleting")}
      phase={phase}
      size="impact"
      title={nothingEligible ? t("blockedTitle") : t("title")}
    >
      {items === undefined ? null : (
        <>
          <EligibilitySummary
            eligibleCount={eligibleIds.length}
            items={items}
            knownBooks={knownBooks}
          />
          {eligibleIds.length > 0 ? (
            <BookDeleteConsequences
              count={eligibleIds.length}
              leavesQueue={eligibleIds.some((id) => knownBooks.get(id)?.isInReadingQueue === true)}
            />
          ) : null}
        </>
      )}
    </DestructiveConfirmation>
  );
}

function EligibilitySummary({
  eligibleCount,
  items,
  knownBooks,
}: {
  eligibleCount: number;
  items: readonly BookDeleteEligibility[];
  knownBooks: ReadonlyMap<string, KnownBook>;
}) {
  const t = useTranslations("books.deleteConfirm");
  const locale = useLocale();
  const excluded = items.filter((item) => item.status !== "eligible");
  const rows = excluded.flatMap((item) => {
    const book = knownBooks.get(item.bookId);
    return book === undefined ? [] : [{ item, title: book.title }];
  });
  const shownRows = rows.slice(0, EXCLUDED_ROW_LIMIT);
  const hiddenCount = excluded.length - shownRows.length;
  const listFormat = new Intl.ListFormat(locale, { type: "conjunction" });

  return (
    <>
      <div className="flex flex-col gap-2 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t("bulk.availability")}
        </p>
        <dl className="flex flex-col gap-1.5">
          <SummaryRow label={t("bulk.selectedCount")} value={items.length} />
          <SummaryRow label={t("bulk.eligibleCount")} value={eligibleCount} />
          {excluded.length > 0 ? (
            <SummaryRow label={t("bulk.excludedCount")} value={excluded.length} />
          ) : null}
        </dl>
      </div>
      {excluded.length > 0 ? (
        <div className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2.5 text-sm text-warning">
          <UiIcon className="mt-0.5" name="alert-triangle" size={16} />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-medium wrap-break-word">{t("bulk.staysTitle")}</p>
            {shownRows.length > 0 ? (
              <ul className="flex flex-col gap-0.5">
                {shownRows.map(({ item, title }) => (
                  <li className="wrap-break-word" key={item.bookId}>
                    {t("bulk.excludedRow", {
                      reasons: listFormat.format(
                        notDeletedReasonsOf(item).map((reason) => t(REASON_KEY[reason])),
                      ),
                      title,
                    })}
                  </li>
                ))}
              </ul>
            ) : null}
            {hiddenCount > 0 ? (
              <p className="wrap-break-word">{t("bulk.moreExcluded", { count: hiddenCount })}</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

function SummaryRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="min-w-0 text-muted-foreground">{label}</dt>
      <dd className="font-medium text-foreground tabular-nums">{value}</dd>
    </div>
  );
}
