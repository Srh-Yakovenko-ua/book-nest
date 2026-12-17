"use client";

import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";

const NOTIFICATION_SKELETON_COUNT = 4;

export function NotificationSkeletonList() {
  const t = useTranslations("notifications.states");

  return (
    <div className="flex flex-col" role="status">
      <span className="sr-only">{t("loading")}</span>
      {Array.from({ length: NOTIFICATION_SKELETON_COUNT }, (_, index) => (
        <div
          aria-hidden
          className="flex flex-col gap-2 border-b border-border/50 px-3 py-3"
          key={index}
        >
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-16" />
        </div>
      ))}
    </div>
  );
}
