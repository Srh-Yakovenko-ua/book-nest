"use client";

import type { DedicationsSummaryView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import type { SummaryCard } from "@/components/catalog/summary-cards";
import type { RefetchErrorState } from "@/components/refetch-error-banner";

import { SummaryCards } from "@/components/catalog/summary-cards";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { SummaryError } from "@/components/summary-error";

type DedicationsCardKey = "favorites" | "fromFinished" | "topAuthor" | "topGenre" | "total";

type DedicationsSummaryCardsProps = {
  cards: SummaryCard[];
  isError: boolean;
  isLoading: boolean;
  mobileAction: ReactNode;
  onRetry: () => void;
  refetchError: Nullable<RefetchErrorState>;
};

type SummaryCardFrame = Pick<SummaryCard, "icon" | "iconTone" | "label" | "mobileLabels">;

const DEDICATIONS_SUMMARY = {
  mobileTileCount: 3,
  nameValueClassName: "text-lg leading-snug line-clamp-2",
  order: ["total", "favorites", "fromFinished", "topGenre", "topAuthor"],
} as const;

export function DedicationsSummaryCards({
  cards,
  isError,
  isLoading,
  mobileAction,
  onRetry,
  refetchError,
}: DedicationsSummaryCardsProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <SummaryError state={isError ? { onRetry } : null}>
        <SummaryCards
          cards={cards}
          isLoading={isLoading}
          mobileAction={mobileAction}
          mobileCards={cards.slice(0, DEDICATIONS_SUMMARY.mobileTileCount)}
          mobileLayout="compact"
        />
      </SummaryError>
      {isError ? <div className="empty:hidden sm:hidden">{mobileAction}</div> : null}
      <RefetchErrorBanner className="py-1.5 text-xs" state={refetchError} />
    </div>
  );
}

export function useDedicationsSummaryCards({
  genreNameByKey,
  summary,
}: {
  genreNameByKey: Map<string, string>;
  summary: DedicationsSummaryView | undefined;
}): SummaryCard[] {
  const t = useTranslations("dedications.summary");

  const mobileLabels = (key: DedicationsCardKey) => ({
    compact: t(`mobile.compact.${key}`),
    detailed: t(`mobile.detailed.${key}`),
  });

  const frames = {
    favorites: {
      icon: "heart",
      iconTone: "favorite",
      label: t("favorites"),
      mobileLabels: mobileLabels("favorites"),
    },
    fromFinished: {
      icon: "check-circle",
      iconTone: "success",
      label: t("fromFinished"),
      mobileLabels: mobileLabels("fromFinished"),
    },
    topAuthor: {
      icon: "user",
      iconTone: "info",
      label: t("topAuthor"),
      mobileLabels: mobileLabels("topAuthor"),
    },
    topGenre: {
      icon: "tag",
      iconTone: "genre",
      label: t("topGenre"),
      mobileLabels: mobileLabels("topGenre"),
    },
    total: {
      icon: "quote",
      iconTone: "primary",
      label: t("total"),
      mobileLabels: mobileLabels("total"),
    },
  } satisfies Record<DedicationsCardKey, SummaryCardFrame>;

  if (summary === undefined) {
    return DEDICATIONS_SUMMARY.order.map((key) => ({ ...frames[key], value: t("empty") }));
  }

  const {
    authorsCount,
    favoriteCount,
    finishedCount,
    topAuthor,
    topGenre,
    totalCount,
    unfinishedCount,
  } = summary;

  return [
    {
      ...frames.total,
      microfact:
        authorsCount === undefined ? undefined : t("authorsMicrofact", { count: authorsCount }),
      unit: t("unit", { count: totalCount }),
      value: totalCount,
    },
    {
      ...frames.favorites,
      microfact:
        totalCount > 0
          ? t("favoritesMicrofact", { percent: Math.round((favoriteCount / totalCount) * 100) })
          : undefined,
      unit: t("unit", { count: favoriteCount }),
      value: favoriteCount,
    },
    {
      ...frames.fromFinished,
      microfact:
        unfinishedCount > 0
          ? t("fromUnfinishedMicrofact", { count: unfinishedCount })
          : t("fromUnfinishedMicrofactNone"),
      unit: t("unit", { count: finishedCount }),
      value: finishedCount,
    },
    {
      ...frames.topGenre,
      microfact: topGenre === null ? undefined : t("topGenreMicrofact", { count: topGenre.count }),
      value:
        topGenre === null ? t("empty") : (genreNameByKey.get(topGenre.genre) ?? topGenre.genre),
      valueClassName: DEDICATIONS_SUMMARY.nameValueClassName,
    },
    {
      ...frames.topAuthor,
      microfact:
        topAuthor === null ? undefined : t("topAuthorMicrofact", { count: topAuthor.count }),
      value: topAuthor === null ? t("empty") : topAuthor.name,
      valueClassName: DEDICATIONS_SUMMARY.nameValueClassName,
    },
  ];
}
