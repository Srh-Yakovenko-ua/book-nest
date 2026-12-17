"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { SummaryCard } from "@/components/catalog/summary-cards";
import type { MobilePageOverviewTab } from "@/components/ui/mobile-page-overview-panel";

import { SummaryDetails } from "@/components/catalog/summary-mobile";
import {
  MobilePageOverviewPanel,
  MobilePageOverviewTrigger,
  useMobilePageOverviewPanel,
} from "@/components/ui/mobile-page-overview-panel";

import type { WishlistBestOffer } from "../model/books-to-buy-derive";

import { WishlistBestOffersBlock, WishlistUnsetOwnershipBlock } from "./books-to-buy-sidebar";

type BooksToBuyOverviewPanelProps = {
  bestOffers: Nullable<WishlistBestOffer[]>;
  isLoading: boolean;
  summaryCards: Nullable<SummaryCard[]>;
};

export function BooksToBuyOverviewPanel({
  bestOffers,
  isLoading,
  summaryCards,
}: BooksToBuyOverviewPanelProps) {
  const t = useTranslations("booksToBuy.overviewPanel");
  const tDetails = useTranslations("booksToBuy.summary.mobile");
  const panel = useMobilePageOverviewPanel();

  const summaryTab: Nullable<MobilePageOverviewTab> =
    summaryCards === null
      ? null
      : {
          content: <SummaryDetails cards={summaryCards} title={tDetails("title")} />,
          id: "overview",
          label: t("tabs.overview"),
        };
  const offersTab: Nullable<MobilePageOverviewTab> =
    bestOffers === null
      ? null
      : {
          badge: bestOffers.length,
          content: <WishlistBestOffersBlock bestOffers={bestOffers} isLoading={isLoading} />,
          id: "offers",
          label: t("tabs.offers"),
        };
  const attentionTab: MobilePageOverviewTab = {
    content: <WishlistUnsetOwnershipBlock />,
    id: "attention",
    label: t("tabs.attention"),
  };
  const tabs = [summaryTab, offersTab, attentionTab].filter((tab) => tab !== null);

  return (
    <>
      <MobilePageOverviewTrigger label={t("trigger")} onClick={() => panel.setOpen(true)} />

      <MobilePageOverviewPanel
        closeLabel={t("close")}
        loading={isLoading}
        panel={panel}
        subtitle={t("subtitle")}
        tabs={tabs}
        title={t("title")}
      />
    </>
  );
}
