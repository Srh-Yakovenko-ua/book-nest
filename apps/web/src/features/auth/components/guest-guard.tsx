"use client";

import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { usePathname, useRouter } from "@/i18n/navigation";

import { useGuardedSession } from "../hooks/use-guarded-session";
import { safeInternalPath } from "../lib/safe-redirect";
import { GuardFallback } from "./guard-fallback";

const GUEST_GUARD_EXEMPT_PATHS = ["/verify-email"];

export function GuestGuard({ children }: { children: ReactNode }) {
  const { kind } = useGuardedSession();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const isExempt = GUEST_GUARD_EXEMPT_PATHS.includes(pathname);
  const target = safeInternalPath(searchParams.get("from")) ?? "/";

  useEffect(() => {
    if (isExempt) return;
    if (kind !== "signed-in") return;
    router.replace(target);
  }, [isExempt, kind, router, target]);

  if (isExempt) return children;
  if (kind === "signed-out" || kind === "recovering") return children;

  return <GuardFallback />;
}
