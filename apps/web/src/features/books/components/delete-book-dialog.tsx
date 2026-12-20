"use client";

import type { BookDeleteBlockReason } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { BlockedResolver, ConfirmationPhase } from "@/components/destructive-confirmation";
import type { FeedbackSession } from "@/lib/recovery-feedback";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";
import { classifyMutationError, HTTP_STATUS } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import type { DeletedBookReceipt } from "../model/book-delete";

import { useDeleteBook } from "../api/use-book-actions";
import { useBookDeletePreview } from "../api/use-book-delete-preview";
import { useDeletedBooksFeedback } from "../hooks/use-deleted-books-feedback";
import { deleteBlockReasonsOf } from "../model/book-delete";
import { BookDeleteConsequences } from "./book-delete-consequences";

type DeleteBookDialogProps = {
  book: { id: string; inReadingQueue: boolean; title: string };
  onCloseAutoFocus?: (event: Event) => void;
  onDeleted: (receipt: DeletedBookReceipt) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

type DeleteView =
  | { kind: "blocked"; reasons: readonly BookDeleteBlockReason[] }
  | { kind: "eligible"; phase: ConfirmationPhase }
  | { kind: "unavailable" };

type SubmitState =
  | { kind: "blocked"; reasons: readonly BookDeleteBlockReason[] }
  | { kind: "failed" }
  | { kind: "idle" }
  | { kind: "unavailable" };

const IDLE: SubmitState = { kind: "idle" };

const RESOLVER_HREF = { delivery: "/delivery/in-transit", loan: "/loans" } as const;

const BLOCK_REASON_KEY = {
  active_delivery: "blocked.activeDelivery",
  active_loan: "blocked.activeLoan",
} as const satisfies Record<BookDeleteBlockReason, string>;

export function DeleteBookDialog({
  book,
  onCloseAutoFocus,
  onDeleted,
  onOpenChange,
  open,
}: DeleteBookDialogProps) {
  const t = useTranslations("books.deleteConfirm");
  const tCommon = useTranslations("common");
  const preview = useBookDeletePreview({ bookIds: [book.id], enabled: open });
  const deleteBook = useDeleteBook();
  const { announceBookDeleted } = useDeletedBooksFeedback();
  const [submitState, setSubmitState] = useState<SubmitState>(IDLE);

  function currentView(): DeleteView {
    if (deleteBook.isPending) return { kind: "eligible", phase: { kind: "pending" } };
    if (submitState.kind === "blocked" || submitState.kind === "unavailable") return submitState;
    if (preview.isFetching || preview.isPending) {
      return { kind: "eligible", phase: { kind: "preview-loading" } };
    }
    if (preview.isError) {
      return {
        kind: "eligible",
        phase: { kind: "preview-error", onRetryPreview: () => void preview.refetch() },
      };
    }
    const eligibility = preview.data.items.find((item) => item.bookId === book.id);
    if (eligibility === undefined || eligibility.status === "unavailable") {
      return { kind: "unavailable" };
    }
    if (eligibility.status === "blocked") return { kind: "blocked", reasons: eligibility.reasons };
    if (submitState.kind === "failed") {
      return { kind: "eligible", phase: { kind: "error", message: t("error") } };
    }
    return { kind: "eligible", phase: { kind: "ready" } };
  }

  function changeOpen(next: boolean) {
    if (!next) setSubmitState(IDLE);
    onOpenChange(next);
  }

  function settleFailure({ error, session }: { error: unknown; session: FeedbackSession }) {
    const failure = classifyMutationError(error);
    if (failure.kind === "unknown") {
      changeOpen(false);
      showUnknownOutcome({
        description: tCommon("outcome.unknownDescription"),
        session,
        title: tCommon("outcome.unknownTitle"),
      });
      return;
    }
    const reasons = deleteBlockReasonsOf(failure.error);
    if (reasons !== null) {
      setSubmitState({ kind: "blocked", reasons });
      return;
    }
    if (failure.error.status === HTTP_STATUS.notFound) {
      setSubmitState({ kind: "unavailable" });
      return;
    }
    setSubmitState({ kind: "failed" });
  }

  async function confirmDelete() {
    const target = { id: book.id, title: book.title };
    const session = captureFeedbackSession();
    setSubmitState(IDLE);
    const result = await deleteBook.mutateAsync(target.id).catch((error: unknown) => {
      settleFailure({ error, session });
      return null;
    });
    if (result === null) return;
    if (!isFeedbackSessionCurrent(session)) {
      changeOpen(false);
      return;
    }
    const receipt = { bookId: result.bookId, deletedAt: result.deletedAt };
    onDeleted(receipt);
    changeOpen(false);
    announceBookDeleted({ receipt, session, title: target.title });
  }

  function viewContent(current: DeleteView): {
    body: ReactNode;
    description: string;
    phase: ConfirmationPhase;
    title: string;
  } {
    switch (current.kind) {
      case "blocked":
        return {
          body: <BlockReasons reasons={current.reasons} />,
          description: t("blocked.description", { title: book.title }),
          phase: { kind: "blocked", resolver: blockResolver(current.reasons) },
          title: t("blocked.title"),
        };
      case "eligible":
        return {
          body: <BookDeleteConsequences count={1} leavesQueue={book.inReadingQueue} />,
          description: t("description", { title: book.title }),
          phase: current.phase,
          title: t("title"),
        };
      case "unavailable":
        return {
          body: null,
          description: t("unavailable.description"),
          phase: { kind: "blocked" },
          title: t("unavailable.title"),
        };
      default:
        return assertNever(current);
    }
  }

  function blockResolver(reasons: readonly BookDeleteBlockReason[]): BlockedResolver | undefined {
    if (reasons.includes("active_loan")) {
      return { href: RESOLVER_HREF.loan, label: t("blocked.viewLoan") };
    }
    if (reasons.includes("active_delivery")) {
      return { href: RESOLVER_HREF.delivery, label: t("blocked.viewDelivery") };
    }
    return undefined;
  }

  const content = viewContent(currentView());

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirm")}
      description={content.description}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={confirmDelete}
      onOpenChange={changeOpen}
      open={open}
      pendingLabel={tCommon("pending.deleting")}
      phase={content.phase}
      title={content.title}
    >
      {content.body}
    </DestructiveConfirmation>
  );
}

function BlockReasons({ reasons }: { reasons: readonly BookDeleteBlockReason[] }) {
  const t = useTranslations("books.deleteConfirm");
  if (reasons.length === 0) return null;

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {t("blocked.reasonsTitle")}
      </p>
      <ul className="flex flex-col gap-1 text-foreground">
        {reasons.map((reason) => (
          <li className="wrap-break-word" key={reason}>
            {t(BLOCK_REASON_KEY[reason])}
          </li>
        ))}
      </ul>
    </div>
  );
}
