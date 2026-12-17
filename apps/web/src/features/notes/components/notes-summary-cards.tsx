"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import type { SummaryCard } from "@/components/catalog/summary-cards";
import type { RefetchErrorState } from "@/components/refetch-error-banner";

import { SummaryCards } from "@/components/catalog/summary-cards";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { SummaryError } from "@/components/summary-error";

type NotesSummaryCardsProps = {
  cards: SummaryCard[];
  isError: boolean;
  isLoading: boolean;
  mobileAction: ReactNode;
  onRetry: () => void;
  refetchError: Nullable<RefetchErrorState>;
};

export function NotesSummaryCards({
  cards,
  isError,
  isLoading,
  mobileAction,
  onRetry,
  refetchError,
}: NotesSummaryCardsProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <RefetchErrorBanner className="py-1.5" state={refetchError} />
      <SummaryError state={isError ? { onRetry } : null}>
        <SummaryCards
          cards={cards}
          isLoading={isLoading}
          mobileAction={mobileAction}
          mobileLayout="compact"
        />
      </SummaryError>
      {isError ? <div className="empty:hidden sm:hidden">{mobileAction}</div> : null}
    </div>
  );
}
