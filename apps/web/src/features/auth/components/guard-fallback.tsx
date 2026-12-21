"use client";

import { useTranslations } from "next-intl";

import { Spinner } from "@/components/spinner";

import { useAuthStore } from "../model/auth-store";

export function GuardFallback() {
  const t = useTranslations("auth.session");
  const isSigningOut = useAuthStore((state) => state.status === "signing-out");

  return (
    <div
      aria-busy
      aria-live="polite"
      className="flex min-h-svh flex-col items-center justify-center gap-3 bg-background text-muted-foreground"
      role="status"
    >
      <Spinner className="text-primary" size="lg" />
      <span className="text-sm">{t(isSigningOut ? "signingOut" : "checking")}</span>
    </div>
  );
}
