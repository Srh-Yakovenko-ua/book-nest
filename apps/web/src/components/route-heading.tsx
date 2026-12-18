"use client";

import type { ReactNode } from "react";

import { focusOnMount } from "@/lib/focus-on-mount";
import { cn } from "@/lib/utils";

type RouteHeadingProps = {
  children: ReactNode;
  className?: string;
};

export function RouteHeading({ children, className }: RouteHeadingProps) {
  return (
    <h1
      className={cn(
        "rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
      ref={focusOnMount}
      tabIndex={-1}
    >
      {children}
    </h1>
  );
}
