"use client";

import type { Nullable } from "@app/shared";
import type { ComponentProps, ReactNode } from "react";

import { useTranslations } from "next-intl";
import { Fragment, useEffect, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";
import { keepToastsAbove } from "@/lib/toast-clearance";
import { cn } from "@/lib/utils";

import { useSelection, useSelectionContext, useSelectionSummary } from "./selection-context";

export type BulkBarAction = {
  icon: ComponentProps<typeof UiIcon>["name"];
  id: string;
  inlineFrom: "compact" | "medium" | "never" | "wide";
  label: string;
  onSelect: (opener: Nullable<HTMLElement>) => void;
  tone?: "destructive" | "primary";
};

type BarTier = "compact" | "medium" | "wide";

const BAR_TIER_RANK = { compact: 0, medium: 1, never: 3, wide: 2 } as const;

const BAR_TIER_MIN_WIDTH = { medium: 560, wide: 880 } as const;

const SELECTED_KEY = { books: "selectedBooks", shipments: "selectedShipments" } as const;

type BulkActionBarProps = {
  actions: readonly BulkBarAction[];
  details?: ReactNode;
  isBlocked?: boolean;
  isPending: boolean;
  onReview: () => void;
};

export function BulkActionBar({
  actions,
  details,
  isBlocked = false,
  isPending,
  onReview,
}: BulkActionBarProps) {
  const t = useTranslations("common.bulkSelection.mode");
  const tResult = useTranslations("common.bulkSelection.result");
  const { barId, toggleId, unit } = useSelectionContext();
  const isTransitioning = useSelection((state) => state.isTransitioning);
  const { outsideIds, selectedCount } = useSelectionSummary();
  const regionRef = useRefocusWhenRemoved<HTMLDivElement>(() =>
    document.getElementById(toggleId)?.focus({ preventScroll: true }),
  );
  const [tier, setTier] = useState<BarTier>("wide");
  const moreRef = useRef<HTMLButtonElement>(null);
  const afterMenuRef = useRef<Nullable<BulkBarAction>>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    const region = regionRef.current;
    if (region === null) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      if (width > 0) setTier(tierOf(width));
    });
    observer.observe(region);
    return () => observer.disconnect();
  }, [regionRef]);

  const isInline = ({ inlineFrom }: BulkBarAction) =>
    BAR_TIER_RANK[inlineFrom] <= BAR_TIER_RANK[tier];
  const inline = actions.filter(isInline);
  const overflow = actions.filter((action) => !isInline(action));
  const isDisabled = isBlocked || isTransitioning;

  return (
    <div className="sticky inset-x-0 bottom-3 z-30 safe-bottom sm:pb-0" ref={keepToastsAbove}>
      <div
        aria-busy={isPending}
        aria-label={t("region")}
        className={cn(
          "flex gap-3 rounded-xl border border-border bg-card p-3 text-foreground shadow-pop outline-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:slide-in-from-bottom-3",
          tier === "wide" ? "items-center justify-between" : "flex-col",
        )}
        id={barId}
        ref={regionRef}
        role="region"
        tabIndex={-1}
      >
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3">
            <span className="text-sm font-bold text-ink tabular-nums">
              {t(SELECTED_KEY[unit], { count: selectedCount })}
            </span>
            {details}
            {outsideIds.length > 0 ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {t("outsideLoaded", { count: outsideIds.length })}
              </span>
            ) : null}
            <Button
              aria-disabled={isPending || undefined}
              className="min-h-11 px-0 sm:min-h-8"
              onClick={() => {
                if (!isPending) onReview();
              }}
              size="sm"
              variant="link"
            >
              {isPending ? tResult("pending") : t("review")}
            </Button>
            {tier === "wide" ? <ClearButton isPending={isPending} /> : null}
          </div>
          {tier === "wide" ? null : <ClearButton isCompact isPending={isPending} />}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {inline.map((action) => (
            <Button
              aria-disabled={isPending || undefined}
              className={cn(
                "min-h-11 aria-disabled:cursor-progress aria-disabled:opacity-50",
                tier === "compact" && "flex-1",
              )}
              disabled={isDisabled}
              key={action.id}
              onClick={(event) => {
                if (!isPending) action.onSelect(event.currentTarget);
              }}
              variant={buttonVariant(action.tone)}
            >
              <UiIcon aria-hidden name={action.icon} size={16} />
              {action.label}
            </Button>
          ))}
          {overflow.length > 0 ? (
            <DropdownMenu
              onOpenChange={(next) => setIsMenuOpen(next && !isPending)}
              open={isMenuOpen && !isPending}
            >
              <DropdownMenuTrigger asChild disabled={isDisabled}>
                <Button
                  aria-disabled={isPending || undefined}
                  className="min-h-11 aria-disabled:cursor-progress aria-disabled:opacity-50"
                  ref={moreRef}
                  variant="secondary"
                >
                  <UiIcon aria-hidden name="more" size={16} />
                  {t("more")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-64 max-w-[calc(100vw-2rem)]"
                onCloseAutoFocus={(event) => {
                  const action = afterMenuRef.current;
                  if (action === null) return;
                  afterMenuRef.current = null;
                  event.preventDefault();
                  moreRef.current?.focus();
                  action.onSelect(moreRef.current);
                }}
              >
                {overflow.map((action, index) => (
                  <Fragment key={action.id}>
                    {action.tone === "destructive" && index > 0 ? <DropdownMenuSeparator /> : null}
                    <DropdownMenuItem
                      className="min-h-11"
                      onSelect={() => {
                        afterMenuRef.current = action;
                      }}
                      variant={action.tone === "destructive" ? "destructive" : "default"}
                    >
                      <UiIcon aria-hidden name={action.icon} size={16} />
                      {action.label}
                    </DropdownMenuItem>
                  </Fragment>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function SelectionAnnouncement() {
  const t = useTranslations("common.bulkSelection.mode");
  const mode = useSelection((state) => state.mode);
  const { outsideIds, selectedCount } = useSelectionSummary();

  return (
    <p aria-live="polite" className="sr-only">
      {mode ? t("announcement", { count: selectedCount, outside: outsideIds.length }) : null}
    </p>
  );
}

function buttonVariant(tone: BulkBarAction["tone"]) {
  if (tone === "primary") return "default";
  return tone ?? "secondary";
}

function ClearButton({
  isCompact = false,
  isPending,
}: {
  isCompact?: boolean;
  isPending: boolean;
}) {
  const t = useTranslations("common.bulkSelection.mode");
  const { store } = useSelectionContext();

  return (
    <Button
      aria-label={isCompact ? t("clear") : undefined}
      className={isCompact ? "size-11 shrink-0" : "min-h-11 px-0 sm:min-h-8"}
      disabled={isPending}
      onClick={store.clear}
      size={isCompact ? "default" : "sm"}
      variant={isCompact ? "ghost" : "link"}
    >
      {isCompact ? <UiIcon aria-hidden name="x" size={16} /> : t("clear")}
    </Button>
  );
}

function tierOf(width: number): BarTier {
  if (width >= BAR_TIER_MIN_WIDTH.wide) return "wide";
  return width >= BAR_TIER_MIN_WIDTH.medium ? "medium" : "compact";
}
