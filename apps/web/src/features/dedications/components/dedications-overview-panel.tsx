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

import { DedicationsAboutSections } from "./dedications-sidebar";

type DedicationsOverviewPanelProps = {
  isLoading: boolean;
  onChooseBook: () => void;
  summaryCards: Nullable<SummaryCard[]>;
};

export function DedicationsOverviewPanel({
  isLoading,
  onChooseBook,
  summaryCards,
}: DedicationsOverviewPanelProps) {
  const t = useTranslations("dedications.overviewPanel");
  const tDetails = useTranslations("dedications.summary.mobile");
  const panel = useMobilePageOverviewPanel();

  const aboutTab: MobilePageOverviewTab = {
    content: (
      <div className="flex flex-col gap-4">
        <DedicationsAboutSections onChooseBook={() => panel.closeThen(onChooseBook)} />
      </div>
    ),
    id: "about",
    label: t("tabs.about"),
  };
  const tabs: MobilePageOverviewTab[] =
    summaryCards === null
      ? [aboutTab]
      : [
          {
            content: <SummaryDetails cards={summaryCards} title={tDetails("title")} />,
            id: "overview",
            label: t("tabs.overview"),
          },
          aboutTab,
        ];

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
