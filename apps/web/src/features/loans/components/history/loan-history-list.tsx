"use client";

import type { LoanHistoryListItemView } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";
import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { RefreshingRegion } from "@/components/refreshing-region";
import { assertNever } from "@/lib/assert-never";

import { LoansNoResults } from "../loans-no-results";
import { LoanHistoryRow } from "./loan-history-row";
import { LoanHistoryListSkeleton } from "./loan-history-skeleton";

type LoanHistoryListProps = {
  items: LoanHistoryListItemView[];
  onClearAll: () => void;
  onClearSearch: () => void;
  onCorrectDate: (loanId: string) => void;
  onEditNote: (loanId: string) => void;
  onOpenActiveLoans: () => void;
  onOpenContact: (contactId: string) => void;
  onOpenDetails: (loanId: string) => void;
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
  state: ResolvedContentState;
};

export function LoanHistoryList({
  items,
  onClearAll,
  onClearSearch,
  onCorrectDate,
  onEditNote,
  onOpenActiveLoans,
  onOpenContact,
  onOpenDetails,
  onRetry,
  retryButtonRef,
  state,
}: LoanHistoryListProps) {
  const t = useTranslations("loans.history.states");
  const tPage = useTranslations("loans.pages.history");

  switch (state.base.kind) {
    case "empty":
      return (
        <LoanHistoryEmpty
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          onOpenActiveLoans={onOpenActiveLoans}
          reason={state.base.reason}
        />
      );
    case "error":
    case "restricted":
    case "unavailable": {
      const errorState: EmptyStateEntry = {
        desc: t("error.description"),
        illu: "error-generic",
        primary: { icon: "refresh", label: t("error.retry") },
        title: t("error.title"),
      };

      return (
        <div aria-live="assertive" role="alert">
          <EmptyState onPrimary={onRetry} primaryRef={retryButtonRef} state={errorState} />
        </div>
      );
    }
    case "loading":
      return <LoanHistoryListSkeleton />;
    case "ready":
      return (
        <>
          <h2 className="sr-only">{tPage("listHeading")}</h2>
          <RefreshingRegion isRefreshing={state.activity.update === "updating-criteria"}>
            <ul className="flex flex-col gap-3">
              {items.map((loan) => (
                <li key={loan.id}>
                  <LoanHistoryRow
                    loan={loan}
                    onCorrectDate={() => onCorrectDate(loan.id)}
                    onEditNote={() => onEditNote(loan.id)}
                    onOpenContact={() => onOpenContact(loan.loanContactId)}
                    onOpenDetails={() => onOpenDetails(loan.id)}
                  />
                </li>
              ))}
            </ul>
          </RefreshingRegion>
        </>
      );
    default:
      return assertNever(state.base);
  }
}

function LoanHistoryEmpty({
  onClearAll,
  onClearSearch,
  onOpenActiveLoans,
  reason,
}: Pick<LoanHistoryListProps, "onClearAll" | "onClearSearch" | "onOpenActiveLoans"> & {
  reason: EmptyReason;
}) {
  const t = useTranslations("loans.history.states");

  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return (
        <LoansNoResults
          copy={{ description: t("noResults.description"), title: t("noResults.title") }}
          onClearAll={onClearAll}
          onClearSearch={onClearSearch}
          reason={reason}
        />
      );
    case "contextual":
    case "initial":
    case "neutral":
      return (
        <EmptyState
          onPrimary={onOpenActiveLoans}
          state={{
            desc: t("empty.description"),
            illu: "empty-borrowed",
            primary: { icon: "arrow-right", label: t("empty.cta") },
            title: t("empty.title"),
          }}
        />
      );
    default:
      return assertNever(reason);
  }
}
