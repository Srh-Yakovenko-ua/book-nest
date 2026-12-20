"use client";

import type { TrashEntityType } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

const TRASH_SKELETON = { rows: 4 } as const;

export function TrashEmpty() {
  const t = useTranslations("trash.empty");

  return (
    <EmptyState
      state={{ desc: t("description"), illu: "empty-search", illuSize: "sm", title: t("title") }}
    />
  );
}

export function TrashFilteredEmpty({
  onShowAll,
  type,
}: {
  onShowAll: () => void;
  type: TrashEntityType;
}) {
  const t = useTranslations("trash.filteredEmpty");
  const tTypes = useTranslations("trash.typesPlural");

  return (
    <EmptyState
      onPrimary={onShowAll}
      state={{
        desc: t("description", { type: tTypes(type) }),
        illu: "empty-search",
        illuSize: "sm",
        primary: { icon: "list", label: t("showAll") },
        title: t("title"),
      }}
    />
  );
}

export function TrashLoadError({
  onRetry,
  retryButtonRef,
}: {
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("trash.loadError");
  const tContent = useTranslations("common.contentState");

  return (
    <div aria-live="assertive" role="alert">
      <EmptyState
        onPrimary={onRetry}
        primaryRef={retryButtonRef}
        state={{
          desc: t("description"),
          illu: "error-generic",
          primary: { icon: "refresh", label: tContent("tryAgain") },
          title: t("title"),
        }}
      />
    </div>
  );
}

export function TrashRowsSkeleton() {
  const t = useTranslations("common");

  return (
    <div aria-busy className="flex flex-col gap-3" role="status">
      <span className="sr-only">{t("loading")}</span>
      {Array.from({ length: TRASH_SKELETON.rows }, (_, index) => (
        <Skeleton className="h-36 w-full rounded-xl md:h-16" key={index} />
      ))}
    </div>
  );
}
