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
    <h1 className={cn("outline-none", className)} ref={focusOnMount} tabIndex={-1}>
      {children}
    </h1>
  );
}
