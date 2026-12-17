"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import type { SummaryCard } from "@/components/catalog/summary-cards";

import { topGenreIconSlot } from "@/components/icons";

import type { FavoritesSummary } from "../api/use-favorites-summary";

type FavoritesCardKey = "averageRating" | "finished" | "reading" | "topGenre" | "topTag" | "total";

type LeaderTexts = {
  empty: string;
  single: (count: number) => string;
  tie: (count: number) => string;
};

type SummaryCardContent = Omit<SummaryCard, keyof SummaryCardFrame>;

type SummaryCardFrame = Pick<SummaryCard, "icon" | "iconTone" | "label" | "mobileLabels">;

type TiedLeaders<TRow> = { count: number | undefined; rows: TRow[] };

const FAVORITES_SUMMARY = {
  order: ["total", "reading", "finished", "averageRating", "topGenre", "topTag"],
  tiedLeadersShown: 2,
  tiedValueClassName: "text-lg leading-snug",
  unknownValue: "—",
} as const;

export function useFavoritesSummaryCards({
  genreNameByKey,
  summary,
}: {
  genreNameByKey: Map<string, string>;
  summary: FavoritesSummary | undefined;
}): SummaryCard[] {
  const t = useTranslations("books.library");
  const tFav = useTranslations("favorites");

  const mobileLabels = (key: FavoritesCardKey) => ({
    compact: tFav(`summary.mobile.compact.${key}`),
    detailed: tFav(`summary.mobile.detailed.${key}`),
  });

  const frames = {
    averageRating: {
      icon: "star",
      iconTone: "primary",
      label: tFav("summary.averageRating"),
      mobileLabels: mobileLabels("averageRating"),
    },
    finished: {
      icon: "check-circle",
      iconTone: "success",
      label: tFav("summary.finished"),
      mobileLabels: mobileLabels("finished"),
    },
    reading: {
      icon: "book",
      iconTone: "info",
      label: tFav("summary.reading"),
      mobileLabels: mobileLabels("reading"),
    },
    topGenre: {
      icon: "layers",
      iconTone: "genre",
      label: tFav("summary.topGenre"),
      mobileLabels: mobileLabels("topGenre"),
    },
    topTag: {
      icon: "tag",
      iconTone: "tag",
      label: tFav("summary.topTag"),
      mobileLabels: mobileLabels("topTag"),
    },
    total: {
      icon: "heart",
      iconTone: "favorite",
      label: tFav("summary.total"),
      mobileLabels: mobileLabels("total"),
    },
  } satisfies Record<FavoritesCardKey, SummaryCardFrame>;

  if (summary === undefined) {
    return FAVORITES_SUMMARY.order.map((key) => ({
      ...frames[key],
      value: FAVORITES_SUMMARY.unknownValue,
    }));
  }

  const { averageRating, finished, reading, series, solo, total, wantToRead } = summary;
  const bookUnit = (count: number) => t("summary.unitBook", { count });
  const percentOfTotal = (count: number) => (total > 0 ? Math.round((count / total) * 100) : 0);
  const fact = (text: string): ReactNode => <span className="block truncate">{text}</span>;

  const readingFact = (): string => {
    if (reading > 0) {
      return tFav("summary.readingMicrofactActive", { percentage: percentOfTotal(reading) });
    }
    if (wantToRead > 0) return tFav("summary.readingMicrofactPlanned", { count: wantToRead });
    return tFav("summary.readingMicrofactNone");
  };

  const topGenres = tiedLeaders(summary.topGenres);
  const topGenreNames = topGenres.rows.map((row) => genreNameByKey.get(row.genre) ?? row.genre);
  const topTags = tiedLeaders(summary.topTags);
  const topTagNames = topTags.rows.map((row) => row.tag);

  const content: Record<FavoritesCardKey, SummaryCardContent> = {
    averageRating: {
      microfact: fact(
        averageRating === null
          ? tFav("summary.ratingMicrofactEmpty")
          : tFav("summary.ratingMicrofact"),
      ),
      value: averageRating === null ? tFav("summary.averageRatingEmpty") : averageRating.toFixed(1),
    },
    finished: {
      microfact: fact(
        finished > 0
          ? tFav("summary.finishedMicrofactActive", { percentage: percentOfTotal(finished) })
          : tFav("summary.finishedMicrofactEmpty"),
      ),
      unit: bookUnit(finished),
      value: finished,
    },
    reading: {
      microfact: fact(readingFact()),
      unit: bookUnit(reading),
      value: reading,
    },
    topGenre: {
      iconSlot: topGenreIconSlot(topGenres.rows.map((row) => row.genre)),
      microfact: fact(
        leaderFact({
          leaders: topGenres,
          texts: {
            empty: tFav("summary.topGenreMicrofactEmpty"),
            single: (count) => tFav("summary.topGenreMicrofact", { count }),
            tie: (count) => tFav("summary.topGenreMicrofactTie", { count }),
          },
        }),
      ),
      value: topGenreNames.length === 0 ? tFav("summary.topGenreEmpty") : topGenreNames.join(", "),
      valueClassName: tiedValueClassName(topGenres),
    },
    topTag: {
      microfact: fact(
        leaderFact({
          leaders: topTags,
          texts: {
            empty: tFav("summary.topTagMicrofactEmpty"),
            single: (count) => tFav("summary.topTagMicrofact", { count }),
            tie: (count) => tFav("summary.topTagMicrofactTie", { count }),
          },
        }),
      ),
      value: topTagNames.length === 0 ? tFav("summary.topTagEmpty") : topTagNames.join(", "),
      valueClassName: tiedValueClassName(topTags),
    },
    total: {
      microfact: fact(
        total === 0
          ? tFav("summary.totalMicrofactEmpty")
          : tFav("summary.totalMicrofact", { series, solo }),
      ),
      unit: bookUnit(total),
      value: total,
    },
  };

  return FAVORITES_SUMMARY.order.map((key) => ({ ...frames[key], ...content[key] }));
}

function leaderFact<TRow>({
  leaders,
  texts,
}: {
  leaders: TiedLeaders<TRow>;
  texts: LeaderTexts;
}): string {
  if (leaders.count === undefined) return texts.empty;
  return leaders.rows.length > 1 ? texts.tie(leaders.count) : texts.single(leaders.count);
}

function tiedLeaders<TRow extends { count: number }>(rows: TRow[]): TiedLeaders<TRow> {
  const count = rows[0]?.count;
  if (count === undefined) return { count, rows: [] };
  return {
    count,
    rows: rows.filter((row) => row.count === count).slice(0, FAVORITES_SUMMARY.tiedLeadersShown),
  };
}

function tiedValueClassName<TRow>(leaders: TiedLeaders<TRow>): string | undefined {
  return leaders.rows.length > 1 ? FAVORITES_SUMMARY.tiedValueClassName : undefined;
}
