"use client";

import type { LibraryPublishersSummary } from "@app/shared";
import type { ReactNode } from "react";

import { useLocale, useTranslations } from "next-intl";

import { UiIcon, type UiIconName } from "@/components/icons";
import { MobilePageOverviewLink } from "@/components/ui/mobile-page-overview-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

import { buildMissingPublisherBooksHref } from "../model/missing-publisher-books-href";

const INSIGHTS_SKELETON_BLOCKS = [
  { key: "attention", rows: 1 },
  { key: "unread", rows: 3 },
] as const;

type PublisherInsightsProps = {
  summary: LibraryPublishersSummary;
};

export function hasPublisherInsights(summary: LibraryPublishersSummary | undefined): boolean {
  if (summary === undefined) return false;
  return (
    summary.booksWithoutPublisherCount > 0 ||
    summary.unreadPublishers.length > 0 ||
    summary.bestRatedPublishers.length > 0
  );
}

export function PublisherInsights({ summary }: PublisherInsightsProps) {
  const t = useTranslations("publishers.insights");
  const locale = useLocale();

  return (
    <>
      {summary.booksWithoutPublisherCount > 0 ? (
        <InsightBlock
          icon="alert-triangle"
          iconClassName="text-warning"
          title={t("attention.title")}
        >
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-ink">
              {t("attention.count", { count: summary.booksWithoutPublisherCount })}
            </p>
            <p className="text-xs text-muted-foreground">{t("attention.description")}</p>
          </div>
          <MobilePageOverviewLink
            className="group/insight inline-flex cursor-pointer items-center gap-1.5 self-start rounded-md text-sm font-medium text-primary no-underline transition-colors outline-none hover:text-primary-hover focus-visible:ring-3 focus-visible:ring-ring/50"
            href={buildMissingPublisherBooksHref()}
          >
            <span className="group-hover/insight:underline">{t("attention.action")}</span>
            <UiIcon
              aria-hidden
              className="transition-transform group-hover/insight:translate-x-0.5"
              name="arrow-right"
              size={15}
            />
          </MobilePageOverviewLink>
        </InsightBlock>
      ) : null}

      {summary.unreadPublishers.length > 0 ? (
        <InsightBlock icon="book-open-text" iconClassName="text-info" title={t("unread.title")}>
          <ul className="-mx-1.5 flex flex-col divide-y divide-border/60">
            {summary.unreadPublishers.map((publisher) => (
              <UnreadPublisherRow
                count={t("unread.count", { count: publisher.unreadCount })}
                id={publisher.id}
                key={publisher.id}
                name={publisher.name}
              />
            ))}
          </ul>
        </InsightBlock>
      ) : null}

      {summary.bestRatedPublishers.length > 0 ? (
        <InsightBlock icon="star" iconClassName="text-favorite" title={t("bestRated.title")}>
          <ul className="-mx-1.5 flex flex-col divide-y divide-border/60">
            {summary.bestRatedPublishers.map((publisher) => (
              <BestRatedPublisherRow
                id={publisher.id}
                key={publisher.id}
                name={publisher.name}
                rating={formatNumber(publisher.averageRating, locale, {
                  maximumFractionDigits: 1,
                  minimumFractionDigits: 1,
                })}
                ratingsCount={t("bestRated.ratedCount", { count: publisher.ratedBooksCount })}
              />
            ))}
          </ul>
        </InsightBlock>
      ) : null}
    </>
  );
}

export function PublisherInsightsSkeleton() {
  return (
    <>
      {INSIGHTS_SKELETON_BLOCKS.map((block) => (
        <div
          aria-hidden
          className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card"
          key={block.key}
        >
          <Skeleton className="h-5 w-32" />
          {Array.from({ length: block.rows }, (_, row) => (
            <div className="flex flex-col gap-1.5" key={row}>
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          ))}
        </div>
      ))}
    </>
  );
}

function BestRatedPublisherRow({
  id,
  name,
  rating,
  ratingsCount,
}: {
  id: string;
  name: string;
  rating: string;
  ratingsCount: string;
}) {
  return (
    <li className="py-0.5">
      <MobilePageOverviewLink
        className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 no-underline transition-colors outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50"
        href={`/publishers/${id}`}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-sm font-medium text-ink">{name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{ratingsCount}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-ink tabular-nums">
          <UiIcon aria-hidden className="text-favorite" name="star-fill" size={12} />
          {rating}
        </span>
        <UiIcon
          aria-hidden
          className="shrink-0 text-muted-foreground"
          name="chevron-right"
          size={14}
        />
      </MobilePageOverviewLink>
    </li>
  );
}

function InsightBlock({
  children,
  icon,
  iconClassName,
  title,
}: {
  children: ReactNode;
  icon: UiIconName;
  iconClassName: string;
  title: string;
}) {
  return (
    <section className="sidebar-card-leaf flex flex-col gap-3 overflow-hidden rounded-xl border border-border bg-card p-4 shadow-card">
      <h2 className="flex items-center gap-1.5 font-heading text-sm font-semibold text-ink">
        <UiIcon aria-hidden className={cn("shrink-0", iconClassName)} name={icon} size={16} />
        {title}
      </h2>
      {children}
    </section>
  );
}

function UnreadPublisherRow({ count, id, name }: { count: string; id: string; name: string }) {
  return (
    <li className="py-0.5">
      <MobilePageOverviewLink
        className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 no-underline transition-colors outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50"
        href={`/publishers/${id}`}
      >
        <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium text-ink">{name}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{count}</span>
        <UiIcon
          aria-hidden
          className="shrink-0 text-muted-foreground"
          name="chevron-right"
          size={14}
        />
      </MobilePageOverviewLink>
    </li>
  );
}
