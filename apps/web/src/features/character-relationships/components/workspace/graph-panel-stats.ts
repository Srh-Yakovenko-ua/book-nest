import type { ComponentProps } from "react";

import type { StatCard } from "@/components/ui/stat-card";

const PANEL_STAT_CARD = {
  className: "h-full justify-start px-2.5 py-2 sm:px-2.5 sm:py-2",
  contentClassName: "gap-2 sm:gap-2",
  iconBadgeSize: "md",
  iconTone: "primary",
  labelOverflow: "wrap",
  size: "compact",
  valueClassName: "text-xl leading-tight",
} as const satisfies Partial<ComponentProps<typeof StatCard>>;

export const GRAPH_PANEL_STATS = {
  aboutItem: "relative",
  card: PANEL_STAT_CARD,
  cardWithAbout: {
    ...PANEL_STAT_CARD,
    className: "h-full justify-start py-2 pr-7 pl-2.5 sm:py-2 sm:pr-7 sm:pl-2.5",
  },
  label: "block min-h-7.5 text-xs leading-tight text-wrap",
  list: {
    pair: "grid grid-cols-2 gap-2",
    trio: "grid grid-cols-2 gap-2 @md/panel-stats:grid-cols-3",
  },
  section: "@container/panel-stats",
} as const satisfies {
  aboutItem: string;
  card: Partial<ComponentProps<typeof StatCard>>;
  cardWithAbout: Partial<ComponentProps<typeof StatCard>>;
  label: string;
  list: Record<string, string>;
  section: string;
};
