"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import type { SummaryCard } from "@/components/catalog/summary-cards";
import type { RefetchErrorState } from "@/components/refetch-error-banner";

import { SummaryCards } from "@/components/catalog/summary-cards";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";

const DELIVERY_SUMMARY_LAYOUT = {
  cardCount: 4,
} as const;

type DeliverySummaryCardsProps = {
  cards: SummaryCard[];
  isLoading: boolean;
  mobileAction?: ReactNode;
  refetchError: Nullable<RefetchErrorState>;
};

export function DeliverySummaryCards({
  cards,
  isLoading,
  mobileAction,
  refetchError,
}: DeliverySummaryCardsProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <RefetchErrorBanner className="py-1.5" state={refetchError} />
      <SummaryCards
        cards={cards}
        isLoading={isLoading}
        mobileAction={mobileAction}
        mobileCards={cards.slice(0, DELIVERY_SUMMARY_LAYOUT.cardCount)}
        mobileLayout="compact"
        skeletonCount={DELIVERY_SUMMARY_LAYOUT.cardCount}
      />
    </div>
  );
}
