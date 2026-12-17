"use client";

import { useTranslations } from "next-intl";

import type { InfiniteScrollState } from "@/lib/infinite-scroll-state";

import { UiIcon } from "@/components/icons";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { useInfiniteScrollSentinel } from "@/hooks/use-infinite-scroll-sentinel";
import { assertNever } from "@/lib/assert-never";
import { focusOnMount } from "@/lib/focus-on-mount";
import { cn } from "@/lib/utils";

const FOOTER = {
  allShown: "text-xs text-muted-foreground",
  error: "flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-4 text-center",
  retryIconSize: 14,
  sentinel: "flex min-h-12 items-center justify-center",
} as const;

type InfiniteScrollErrorFocus = "none" | "retry";

type InfiniteScrollFooterProps = {
  allShownLabel?: string;
  autoLoad?: boolean;
  className?: string;
  errorFocus?: InfiniteScrollErrorFocus;
  errorLabel: string;
  onLoadMore: () => void;
  retryLabel?: string;
  state: InfiniteScrollState;
};

export function InfiniteScrollFooter({
  allShownLabel,
  autoLoad = true,
  className,
  errorFocus = "retry",
  errorLabel,
  onLoadMore,
  retryLabel,
  state,
}: InfiniteScrollFooterProps) {
  const t = useTranslations("common");
  const sentinelRef = useInfiniteScrollSentinel({
    enabled: state === "idle" && autoLoad,
    onLoadMore,
  });

  switch (state) {
    case "error":
      return (
        <div className={cn(FOOTER.error, className)} role="alert">
          <p className="text-sm text-error">{errorLabel}</p>
          <Button
            onClick={onLoadMore}
            ref={errorFocus === "retry" ? focusOnMount : undefined}
            size="sm"
            variant="secondary"
          >
            <UiIcon name="refresh" size={FOOTER.retryIconSize} />
            {retryLabel ?? t("retry")}
          </Button>
        </div>
      );
    case "idle":
    case "loading":
      return (
        <div
          aria-busy={state === "loading"}
          aria-live="polite"
          className={cn(FOOTER.sentinel, className)}
          ref={sentinelRef}
          role="status"
        >
          {state === "loading" ? (
            <>
              <Spinner className="text-muted-foreground" />
              <span className="sr-only">{t("loadingMore")}</span>
            </>
          ) : null}
        </div>
      );
    case "none":
      if (allShownLabel === undefined) return null;
      return <p className={cn(FOOTER.allShown, className)}>{allShownLabel}</p>;
    default:
      return assertNever(state);
  }
}
