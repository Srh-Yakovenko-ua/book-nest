"use client";

import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

const CHANGELOG_SKELETON_COUNT = 4;

export function ChangelogSkeletonList() {
  const t = useTranslations("common");

  return (
    <div aria-busy className="flex flex-col" role="status">
      <span className="sr-only">{t("loading")}</span>
      {Array.from({ length: CHANGELOG_SKELETON_COUNT }, (_, index) => (
        <div
          aria-hidden
          className="flex flex-col gap-2 border-b border-border/50 px-3.5 py-3"
          key={index}
        >
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-3 w-14" />
          </div>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-full" />
        </div>
      ))}
    </div>
  );
}
