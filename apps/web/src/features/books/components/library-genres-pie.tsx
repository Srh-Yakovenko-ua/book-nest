"use client";

import { useTranslations } from "next-intl";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";

import { UiIcon } from "@/components/icons";
import { TooltipHint } from "@/components/tooltip-hint";
import { type ChartConfig, ChartContainer } from "@/components/ui/chart";

import { type GenreCount, type GenreShare, genreShares } from "../model/genre-shares";

const PIE_CHART = {
  colors: ["var(--primary)", "var(--success)", "var(--info)"],
  config: {} satisfies ChartConfig,
  remainderColor: "var(--muted-foreground)",
  size: 140,
} as const;

type LibraryGenresPieProps = {
  ariaLabel: string;
  assignmentsTotal?: number;
  genres: GenreCount[];
};

export function LibraryGenresPie({ ariaLabel, assignmentsTotal, genres }: LibraryGenresPieProps) {
  const t = useTranslations("books.library.sidebar");
  const shares = genreShares({ assignmentsTotal, genres, remainderName: t("topGenresOther") });

  return (
    <div className="relative flex flex-col items-center gap-4">
      {assignmentsTotal === undefined ? null : (
        <TooltipHint label={t("topGenresShareHint")}>
          <button
            aria-label={t("topGenresShareHint")}
            className="absolute top-0 right-0 flex size-6 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-sm:hidden"
            type="button"
          >
            <UiIcon aria-hidden name="info" size={14} />
          </button>
        </TooltipHint>
      )}
      <div className="shrink-0" style={{ height: PIE_CHART.size, width: PIE_CHART.size }}>
        <ResponsiveContainer height={PIE_CHART.size} width={PIE_CHART.size}>
          <ChartContainer
            aria-label={ariaLabel}
            className="aspect-square size-full"
            config={PIE_CHART.config}
          >
            <PieChart>
              <Pie
                data={shares}
                dataKey="count"
                innerRadius={0}
                isAnimationActive={false}
                nameKey="name"
                outerRadius="100%"
                stroke="var(--card)"
                strokeWidth={2}
              >
                {shares.map((share, index) => (
                  <Cell fill={shareColor({ index, share })} key={share.key} stroke="var(--card)" />
                ))}
              </Pie>
            </PieChart>
          </ChartContainer>
        </ResponsiveContainer>
      </div>
      <ul className="flex w-full flex-col gap-1.5">
        {shares.map((share, index) => (
          <li className="flex items-center gap-2" key={share.key}>
            <span
              aria-hidden
              className="size-2.5 shrink-0 rounded-[3px]"
              style={{ backgroundColor: shareColor({ index, share }) }}
            />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
              {share.name}
            </span>
            <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
              {share.percent}%
            </span>
          </li>
        ))}
      </ul>
      {assignmentsTotal === undefined ? null : (
        <p className="text-xs text-muted-foreground sm:hidden">{t("topGenresShareHint")}</p>
      )}
    </div>
  );
}

function shareColor({ index, share }: { index: number; share: GenreShare }) {
  if (share.isRemainder) return PIE_CHART.remainderColor;
  return PIE_CHART.colors[index % PIE_CHART.colors.length];
}
