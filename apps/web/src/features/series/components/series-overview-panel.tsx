"use client";

import type { SeriesOverviewView, SeriesView } from "@app/shared";

import { useTranslations } from "next-intl";

import type { SummaryCard } from "@/components/catalog/summary-cards";
import type { MobilePageOverviewTab } from "@/components/ui/mobile-page-overview-panel";

import { SummaryDetails } from "@/components/catalog/summary-mobile";
import {
  MobilePageOverviewPanel,
  MobilePageOverviewTrigger,
  useMobilePageOverviewPanel,
} from "@/components/ui/mobile-page-overview-panel";

import type { SeriesAttentionFilter, SeriesAttentionReason } from "../model/series-derive";

import { SeriesAttentionBlock, SeriesProgressSections } from "./series-sidebar";

type SeriesOverviewPanelProps = {
  activeAttention: null | SeriesAttentionFilter;
  almostReadSeries: SeriesView[];
  attentionCounts: Record<SeriesAttentionReason, number>;
  isLoading: boolean;
  onAttentionSelect: (filter: SeriesAttentionFilter) => void;
  overview: SeriesOverviewView | undefined;
  summaryCards: SummaryCard[];
};

export function SeriesOverviewPanel({
  activeAttention,
  almostReadSeries,
  attentionCounts,
  isLoading,
  onAttentionSelect,
  overview,
  summaryCards,
}: SeriesOverviewPanelProps) {
  const t = useTranslations("series.overviewPanel");
  const tDetails = useTranslations("series.summary.mobile");
  const panel = useMobilePageOverviewPanel();

  const attentionTotal =
    overview?.attentionTotal ??
    Object.values(attentionCounts).reduce((sum, count) => sum + count, 0);

  const tabs: MobilePageOverviewTab[] = [
    {
      content: <SummaryDetails cards={summaryCards} title={tDetails("title")} />,
      id: "overview",
      label: t("tabs.overview"),
    },
    {
      content: (
        <div className="flex flex-col gap-4">
          <SeriesProgressSections
            almostReadSeries={almostReadSeries}
            isLoading={isLoading}
            overview={overview}
          />
        </div>
      ),
      id: "progress",
      label: t("tabs.progress"),
    },
    {
      badge: attentionTotal,
      content: (
        <SeriesAttentionBlock
          activeAttention={activeAttention}
          counts={attentionCounts}
          isLoading={isLoading}
          onSelect={(filter) => panel.closeThen(() => onAttentionSelect(filter))}
        />
      ),
      id: "attention",
      label: t("tabs.attention"),
    },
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
