"use client";

import type { GenresOverviewView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { RefetchErrorState } from "@/components/refetch-error-banner";

import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { SummaryError } from "@/components/summary-error";
import {
  MobilePageOverviewPanel,
  MobilePageOverviewTrigger,
  useMobilePageOverviewPanel,
} from "@/components/ui/mobile-page-overview-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { assertNever } from "@/lib/assert-never";

import { GenreInsightBlocks } from "./genre-insight-blocks";

export type GenresInsightsContent =
  | { kind: "error"; onRetry: () => void }
  | { kind: "ready"; overview: GenresOverviewView; refetchError: Nullable<RefetchErrorState> };

type GenresInsightsProps = {
  content: GenresInsightsContent;
};

const INSIGHTS_SKELETON_BLOCKS = ["dormant", "newForYou", "unrated"] as const;

export function GenresInsightsPanel({ content }: GenresInsightsProps) {
  const t = useTranslations("genres.insights");
  const panel = useMobilePageOverviewPanel();

  return (
    <>
      <MobilePageOverviewTrigger
        icon="sparkles"
        label={t("trigger")}
        onClick={() => panel.setOpen(true)}
      />
      <MobilePageOverviewPanel
        closeLabel={t("close")}
        error={
          content.kind === "error" ? (
            <SummaryError
              state={{ onRetry: content.onRetry }}
              title={t("error")}
              variant="embedded"
            >
              {null}
            </SummaryError>
          ) : undefined
        }
        panel={panel}
        subtitle={t("subtitle")}
        title={t("title")}
      >
        <GenresInsightsBody content={content} />
      </MobilePageOverviewPanel>
    </>
  );
}

export function GenresInsightsSidebar({ content }: GenresInsightsProps) {
  const t = useTranslations("genres.insights");

  return (
    <aside
      aria-label={t("title")}
      className="hidden min-w-0 xl:sticky xl:top-6 xl:flex xl:w-[19rem] xl:shrink-0 xl:flex-col xl:gap-4"
    >
      {content.kind === "error" ? (
        <SummaryError state={{ onRetry: content.onRetry }} title={t("error")}>
          {null}
        </SummaryError>
      ) : (
        <GenresInsightsBody content={content} />
      )}
    </aside>
  );
}

export function GenresInsightsSidebarSkeleton() {
  return (
    <div
      aria-hidden
      className="hidden min-w-0 xl:flex xl:w-[19rem] xl:shrink-0 xl:flex-col xl:gap-4"
      data-slot="genres-insights-placeholder"
    >
      {INSIGHTS_SKELETON_BLOCKS.map((block) => (
        <div
          className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card"
          key={block}
        >
          <Skeleton className="h-4 w-32" />
          {Array.from({ length: 2 }, (_, row) => (
            <div className="flex items-center gap-3" key={row}>
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function GenresInsightsBody({ content }: GenresInsightsProps) {
  switch (content.kind) {
    case "error":
      return null;
    case "ready":
      return (
        <div className="flex flex-col gap-4">
          <RefetchErrorBanner className="py-1.5" state={content.refetchError} />
          <GenreInsightBlocks overview={content.overview} />
        </div>
      );
    default:
      return assertNever(content);
  }
}
