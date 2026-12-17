import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type RefreshingRegionProps = ComponentProps<"div"> & {
  dimmed?: boolean;
  interactionBlocked?: boolean;
  isRefreshing: boolean;
};

export function RefreshingRegion({
  className,
  dimmed,
  interactionBlocked,
  isRefreshing,
  ...props
}: RefreshingRegionProps) {
  return (
    <div
      aria-busy={isRefreshing}
      className={cn(
        "transition-opacity duration-200 motion-reduce:transition-none",
        (dimmed ?? isRefreshing) && "opacity-60",
        className,
      )}
      inert={interactionBlocked ?? isRefreshing}
      {...props}
    />
  );
}
