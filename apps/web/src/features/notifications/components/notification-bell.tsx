"use client";

import type { Nullable, ValueOf } from "@app/shared";

import { NOTIFICATION_BOUNDS } from "@app/shared";
import { useLocale, useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useState } from "react";
import { toast } from "sonner";

import type { ChangelogPopoverState } from "@/features/changelog";
import type { ContentActivity } from "@/lib/content-state";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChangelogSkeletonList, useChangelog, useMarkChangelogSeen } from "@/features/changelog";
import { assertNever } from "@/lib/assert-never";
import { resolveContentState, toContentRequest } from "@/lib/content-state";

import type {
  NotificationLoadMore,
  NotificationPanelState,
} from "../model/notification-panel-state";

import { useMarkAllNotificationsRead } from "../api/use-mark-all-notifications-read";
import { useMarkNotificationsRead } from "../api/use-mark-notifications-read";
import { useNotifications } from "../api/use-notifications";
import { useNotificationsUnreadCount } from "../api/use-notifications-unread-count";
import { NOTIFICATION_LIST_MAX_HEIGHT } from "../model/notification-panel-state";
import { NotificationSkeletonList } from "./notification-skeleton-list";

const NOTIFICATION_TABS = {
  changelog: "changelog",
  reminders: "reminders",
} as const satisfies Record<string, string>;

type NotificationTab = ValueOf<typeof NOTIFICATION_TABS>;

const NOTIFICATION_TAB_VALUES: readonly string[] = Object.values(NOTIFICATION_TABS);

const ChangelogPopoverContent = dynamic(
  () =>
    import("@/features/changelog/components/changelog-popover-content").then(
      (m) => m.ChangelogPopoverContent,
    ),
  { loading: () => <ChangelogSkeletonList />, ssr: false },
);

const NotificationPanel = dynamic(
  () => import("./notification-panel").then((m) => m.NotificationPanel),
  { loading: () => <NotificationSkeletonList />, ssr: false },
);

export function NotificationBell() {
  const t = useTranslations("notifications");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<NotificationTab>(NOTIFICATION_TABS.reminders);

  const unreadCountQuery = useNotificationsUnreadCount();
  const notificationsQuery = useNotifications({ enabled: open });
  const changelogQuery = useChangelog(locale);
  const markAllRead = useMarkAllNotificationsRead();
  const markRead = useMarkNotificationsRead();
  const markChangelogSeen = useMarkChangelogSeen();

  const reminderUnread: Nullable<number> = unreadCountQuery.data?.unreadCount ?? null;
  const changelogUnread: Nullable<number> = changelogQuery.data?.pages[0]?.unreadCount ?? null;
  const hasProductUpdates = changelogUnread !== null && changelogUnread > 0;
  const isAllRead = reminderUnread === 0 && changelogUnread === 0;

  function describeUnread(): Nullable<string> {
    if (reminderUnread !== null && reminderUnread > 0) {
      return hasProductUpdates
        ? t("bell.ariaLabelUnreadWithUpdates", { count: reminderUnread })
        : t("bell.ariaLabelUnread", { count: reminderUnread });
    }
    if (hasProductUpdates) return t("bell.ariaLabelUpdates");
    return null;
  }

  const unreadLabel = describeUnread();
  const unreadAnnouncement = unreadLabel ?? (isAllRead ? t("bell.ariaLabelAllRead") : "");

  function revealChangelog() {
    if (hasProductUpdates && !markChangelogSeen.isPending) markChangelogSeen.mutate();
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next && tab === NOTIFICATION_TABS.changelog) revealChangelog();
  }

  function handleTabChange(value: string) {
    if (!isNotificationTab(value)) return;
    setTab(value);
    if (value === NOTIFICATION_TABS.changelog) revealChangelog();
  }

  return (
    <>
      <span className="sr-only" role="status">
        {unreadAnnouncement}
      </span>
      <Popover onOpenChange={handleOpenChange} open={open}>
        <PopoverTrigger asChild>
          <Button
            aria-label={unreadLabel ?? t("bell.ariaLabel")}
            className="relative size-9 rounded-lg text-muted-foreground transition-all duration-150 hover:bg-muted hover:text-foreground max-sm:touch-target"
            size="icon"
            variant="ghost"
          >
            <UiIcon name="bell" size={18} />
            {reminderUnread !== null && reminderUnread > 0 ? (
              <span
                aria-hidden
                className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-xs leading-none font-semibold text-primary-foreground tabular-nums ring-2 ring-background"
              >
                {formatBadgeCount(reminderUnread)}
              </span>
            ) : null}
            {hasProductUpdates ? (
              <span
                aria-hidden
                className="absolute right-1.5 bottom-1.5 size-2 rounded-full bg-info ring-2 ring-background"
                data-testid="product-updates-dot"
              />
            ) : null}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label={t("bell.ariaLabel")}
          className="w-[22rem] max-w-[calc(100vw-1.5rem)] gap-0 p-0"
          sideOffset={8}
        >
          <Tabs className="gap-0" onValueChange={handleTabChange} value={tab}>
            <div className="border-b border-border/60 p-2">
              <TabsList className="w-full">
                <TabsTrigger value={NOTIFICATION_TABS.reminders}>
                  {t("tabs.reminders")}
                  <TabCount value={reminderUnread} />
                </TabsTrigger>
                <TabsTrigger value={NOTIFICATION_TABS.changelog}>
                  {t("tabs.changelog")}
                  {hasProductUpdates ? <ProductUpdatesDot /> : null}
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent
              className="overflow-y-auto"
              style={{ maxHeight: NOTIFICATION_LIST_MAX_HEIGHT }}
              value={NOTIFICATION_TABS.reminders}
            >
              <NotificationPanel
                isMarkingAllRead={markAllRead.isPending}
                locale={locale}
                onMarkAllRead={() =>
                  markAllRead.mutate(undefined, {
                    onError: () => toast.error(t("errors.markAllRead")),
                  })
                }
                onMarkRead={(id) =>
                  markRead.mutate([id], { onError: () => toast.error(t("errors.markRead")) })
                }
                onRetry={() => void notificationsQuery.refetch()}
                state={toPanelState(notificationsQuery)}
                unreadCount={reminderUnread}
              />
            </TabsContent>
            <TabsContent value={NOTIFICATION_TABS.changelog}>
              <ChangelogPopoverContent
                locale={locale}
                onRetry={() => void changelogQuery.refetch()}
                state={toChangelogState(changelogQuery)}
              />
            </TabsContent>
          </Tabs>
        </PopoverContent>
      </Popover>
    </>
  );
}

function formatBadgeCount(value: number): string {
  return value > NOTIFICATION_BOUNDS.unreadBadgeCap
    ? `${NOTIFICATION_BOUNDS.unreadBadgeCap}+`
    : String(value);
}

function isNotificationTab(value: string): value is NotificationTab {
  return NOTIFICATION_TAB_VALUES.includes(value);
}

function ProductUpdatesDot() {
  const t = useTranslations("notifications.tabs");

  return (
    <>
      <span aria-hidden className="size-2 shrink-0 rounded-full bg-info" />
      <span className="sr-only">{t("updatesAvailable")}</span>
    </>
  );
}

function TabCount({ value }: { value: Nullable<number> }) {
  const t = useTranslations("notifications.tabs");

  if (value === null || value === 0) return null;

  return (
    <>
      <span
        aria-hidden
        className="rounded-full bg-primary px-1.5 text-xs leading-4 font-semibold text-primary-foreground tabular-nums"
      >
        {formatBadgeCount(value)}
      </span>
      <span className="sr-only">{t("unreadCount", { count: value })}</span>
    </>
  );
}

function toChangelogState(query: ReturnType<typeof useChangelog>): ChangelogPopoverState {
  const entries = query.data?.pages.flatMap((page) => page.entries);
  const { activity, base } = resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch: false },
    loadedCount: entries?.length,
    pageCount: query.data?.pages.length,
    request: toContentRequest(query),
  });

  switch (base.kind) {
    case "empty":
      return activity.refetchFailed ? { kind: "error" } : { kind: "empty" };
    case "error":
    case "restricted":
    case "unavailable":
      return { kind: "error" };
    case "loading":
      return { kind: "loading" };
    case "ready":
      if (entries === undefined) return { kind: "loading" };
      return {
        entries,
        kind: "ready",
        onLoadMore: () => {
          if (activity.canLoadMore) void query.fetchNextPage();
        },
        pagination: activity.pagination,
      };
    default:
      return assertNever(base);
  }
}

function toPanelLoadMore({
  activity,
  onLoadMore,
}: {
  activity: ContentActivity;
  onLoadMore: () => void;
}): Nullable<NotificationLoadMore> {
  switch (activity.pagination) {
    case "error":
      return { onLoadMore, status: "failed" };
    case "idle":
      return { onLoadMore, status: "idle" };
    case "loading":
      return { onLoadMore, status: "loading" };
    case "none":
      return null;
    default:
      return assertNever(activity.pagination);
  }
}

function toPanelState(query: ReturnType<typeof useNotifications>): NotificationPanelState {
  const items = query.data?.pages.flatMap((page) => page.items);
  const { activity, base } = resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch: false },
    loadedCount: items?.length,
    pageCount: query.data?.pages.length,
    prerequisite: "pending",
    request: toContentRequest(query),
  });

  switch (base.kind) {
    case "empty":
      return activity.refetchFailed ? { kind: "error" } : { kind: "empty" };
    case "error":
    case "restricted":
    case "unavailable":
      return { kind: "error" };
    case "loading":
      return { kind: "loading" };
    case "ready":
      if (items === undefined) return { kind: "loading" };
      return {
        items,
        kind: "ready",
        loadMore: toPanelLoadMore({
          activity,
          onLoadMore: () => {
            if (activity.canLoadMore) void query.fetchNextPage();
          },
        }),
      };
    default:
      return assertNever(base);
  }
}
