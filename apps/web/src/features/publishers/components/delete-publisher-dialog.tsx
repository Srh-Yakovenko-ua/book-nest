"use client";

import type { Nullable, PublisherLinkedBookCounts } from "@app/shared";

import { PUBLISHER_ERROR_CODES, PublisherLinkedBookCountsSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import type { BlockedResolver, ConfirmationPhase } from "@/components/destructive-confirmation";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";
import { UiIcon, type UiIconName } from "@/components/icons";
import { useRouter } from "@/i18n/navigation";
import { classifyMutationError } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import { useDeletePublisher } from "../api/use-delete-publisher";
import { publisherArrival } from "../model/publisher-arrival";
import { buildPublisherBooksHref } from "../model/publisher-books-href";

const TRASHED_BOOKS_HREF = "/trash?type=book";

type DeleteFailure =
  { counts: Nullable<PublisherLinkedBookCounts>; kind: "linkedBooks" } | { kind: "rejected" };

type DeletePublisherDialogProps = {
  booksCount: number;
  linkedBookCounts: PublisherLinkedBookCounts | undefined;
  onCloseAutoFocus: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  publisherId: string;
  publisherName: string;
};

type Eligibility =
  { counts: Nullable<PublisherLinkedBookCounts>; kind: "blocked" } | { kind: "eligible" };

export function DeletePublisherDialog({
  booksCount,
  linkedBookCounts,
  onCloseAutoFocus,
  onOpenChange,
  open,
  publisherId,
  publisherName,
}: DeletePublisherDialogProps) {
  const t = useTranslations("publishers.details.deleteDialog");
  const tCommon = useTranslations("common");
  const tToast = useTranslations("publishers.details.toast");
  const router = useRouter();
  const deletePublisher = useDeletePublisher(publisherId);
  const [failure, setFailure] = useState<Nullable<DeleteFailure>>(null);
  const current = eligibility({ booksCount, failure, linkedBookCounts });

  function changeOpen(next: boolean) {
    if (deletePublisher.isPending) return;
    if (!next) setFailure(null);
    onOpenChange(next);
  }

  function blockedResolver(
    counts: Nullable<PublisherLinkedBookCounts>,
  ): BlockedResolver | undefined {
    if (counts === null) return undefined;
    if (counts.activeBookCount > 0) {
      return { href: buildPublisherBooksHref(publisherId), label: t("viewBooks") };
    }
    if (counts.trashedBookCount > 0) return { href: TRASHED_BOOKS_HREF, label: t("openTrash") };
    return undefined;
  }

  function blockedDescription(counts: Nullable<PublisherLinkedBookCounts>): string {
    if (counts === null) return t("blockedUnknown", { name: publisherName });
    if (counts.activeBookCount > 0) return t("blockedActive", { name: publisherName });
    return t("blockedRetained", { name: publisherName });
  }

  function resolvePhase(): ConfirmationPhase {
    if (current.kind === "blocked") {
      return { kind: "blocked", resolver: blockedResolver(current.counts) };
    }
    if (deletePublisher.isPending) return { kind: "pending" };
    if (failure?.kind === "rejected") return { kind: "error", message: t("genericError") };
    return { kind: "ready" };
  }

  async function confirm() {
    const session = captureFeedbackSession();
    setFailure(null);
    try {
      await deletePublisher.mutateAsync();
      onOpenChange(false);
      if (!isFeedbackSessionCurrent(session)) return;
      toast.success(tToast("deleted"));
      publisherArrival.collection.requestHeadingFocus();
      router.replace("/publishers");
    } catch (error) {
      const linkedBooks = linkedBooksFailure(error);
      if (linkedBooks !== null) {
        setFailure(linkedBooks);
        return;
      }
      if (classifyMutationError(error).kind === "rejected") {
        setFailure({ kind: "rejected" });
        return;
      }
      showUnknownOutcome({
        description: tCommon("outcome.unknownDescription"),
        session,
        title: tCommon("outcome.unknownTitle"),
      });
      onOpenChange(false);
    }
  }

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirm")}
      description={
        current.kind === "blocked"
          ? blockedDescription(current.counts)
          : t("description", { name: publisherName })
      }
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={confirm}
      onOpenChange={changeOpen}
      open={open}
      pendingLabel={tCommon("pending.deleting")}
      phase={resolvePhase()}
      size={current.kind === "blocked" ? "impact" : "simple"}
      title={current.kind === "blocked" ? t("blockedTitle") : t("title")}
    >
      {current.kind === "blocked" && current.counts !== null ? (
        <PublisherUsage counts={current.counts} />
      ) : null}
    </DestructiveConfirmation>
  );
}

function eligibility({
  booksCount,
  failure,
  linkedBookCounts,
}: {
  booksCount: number;
  failure: Nullable<DeleteFailure>;
  linkedBookCounts: PublisherLinkedBookCounts | undefined;
}): Eligibility {
  if (failure?.kind === "linkedBooks") return { counts: failure.counts, kind: "blocked" };
  if (linkedBookCounts === undefined) {
    return booksCount > 0 ? { counts: null, kind: "blocked" } : { kind: "eligible" };
  }
  const linkedTotal = linkedBookCounts.activeBookCount + linkedBookCounts.trashedBookCount;
  return linkedTotal > 0 ? { counts: linkedBookCounts, kind: "blocked" } : { kind: "eligible" };
}

function linkedBooksFailure(error: unknown): Nullable<DeleteFailure> {
  if (!(error instanceof ApiError) || error.code !== PUBLISHER_ERROR_CODES.hasBooks) return null;
  const counts = PublisherLinkedBookCountsSchema.safeParse(error.details);
  return { counts: counts.success ? counts.data : null, kind: "linkedBooks" };
}

function PublisherUsage({ counts }: { counts: PublisherLinkedBookCounts }) {
  const t = useTranslations("publishers.details.deleteDialog");

  return (
    <>
      <div className="flex flex-col gap-2 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t("usageTitle")}
        </p>
        <dl className="flex flex-col divide-y divide-border text-foreground">
          <UsageRow count={counts.activeBookCount} icon="book" label={t("activeBooks")} />
          <UsageRow count={counts.trashedBookCount} icon="trash" label={t("trashedBooks")} />
        </dl>
      </div>
      {counts.trashedBookCount > 0 ? (
        <p className="flex items-start gap-2 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm text-muted-foreground">
          <UiIcon className="mt-0.5" name="info" size={16} />
          <span className="min-w-0 wrap-break-word">{t("retainedNote")}</span>
        </p>
      ) : null}
    </>
  );
}

function UsageRow({ count, icon, label }: { count: number; icon: UiIconName; label: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="flex min-w-0 items-center gap-2">
        <UiIcon className="shrink-0 text-muted-foreground" name={icon} size={16} />
        <span className="wrap-break-word">{label}</span>
      </dt>
      <dd className="font-medium tabular-nums">{count}</dd>
    </div>
  );
}
