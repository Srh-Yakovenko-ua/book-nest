"use client";

import { UsersRound } from "lucide-react";

import { TruncatedText } from "@/components/truncated-text";
import { cn } from "@/lib/utils";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";

import { NETWORK_PANEL_STYLES } from "./graph-network-panel-styles";

type GraphNetworkGroupHeaderProps = {
  kind: NetworkBucketLabel["kind"];
  name: string;
  subtitle?: string;
};

export function GraphNetworkGroupHeader({ kind, name, subtitle }: GraphNetworkGroupHeaderProps) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 py-2">
      <span
        aria-hidden
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl",
          NETWORK_PANEL_STYLES.groupIcon[kind],
        )}
      >
        <UsersRound className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="flex min-w-0 font-sans">
          <TruncatedText
            className="font-heading text-lg leading-tight font-semibold break-words text-ink"
            lines={2}
            text={name}
          />
        </h2>
        {subtitle === undefined ? null : (
          <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
    </div>
  );
}
