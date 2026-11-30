"use client";

import { UsersRound } from "lucide-react";

import { TruncatedText } from "@/components/truncated-text";

type GraphNetworkGroupHeaderProps = {
  name: string;
  subtitle: string;
};

export function GraphNetworkGroupHeader({ name, subtitle }: GraphNetworkGroupHeaderProps) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 py-2">
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
      >
        <UsersRound className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="flex min-w-0">
          <TruncatedText
            className="font-heading text-lg leading-tight font-semibold break-words text-ink"
            lines={2}
            text={name}
          />
        </h2>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}
