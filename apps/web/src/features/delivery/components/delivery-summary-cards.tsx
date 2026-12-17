"use client";

import type { ReactNode } from "react";

import type { SummaryCard } from "@/components/catalog/summary-cards";

import { SummaryCards } from "@/components/catalog/summary-cards";

const DELIVERY_SUMMARY_LAYOUT = {
  cardCount: 4,
} as const;

type DeliverySummaryCardsProps = {
  cards: SummaryCard[];
  isLoading: boolean;
  mobileAction?: ReactNode;
};

export function DeliverySummaryCards({
  cards,
  isLoading,
  mobileAction,
}: DeliverySummaryCardsProps) {
  return (
    <SummaryCards
      cards={cards}
      isLoading={isLoading}
      mobileAction={mobileAction}
      mobileCards={cards.slice(0, DELIVERY_SUMMARY_LAYOUT.cardCount)}
      mobileLayout="compact"
      skeletonCount={DELIVERY_SUMMARY_LAYOUT.cardCount}
    />
  );
}
