"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { FormBanner } from "@/components/form-banner";
import { Button } from "@/components/ui/button";
import { assertNever } from "@/lib/assert-never";
import { focusWhenNothingFocused } from "@/lib/focus-on-mount";
import { cn } from "@/lib/utils";

import { useLogout } from "../api/use-logout";
import { useRetrySessionRefresh } from "../api/use-retry-session-refresh";
import { type SessionStatus, useAuthStore } from "../model/auth-store";

const NOTICE_STATUSES: ReadonlySet<SessionStatus> = new Set<SessionStatus>([
  "expired",
  "recovering",
  "sign-out-unconfirmed",
]);

export function SessionNotice({ className }: { className?: string }) {
  const regionRef = useRef<HTMLDivElement>(null);
  const isShown = useAuthStore((state) => NOTICE_STATUSES.has(state.status));

  useEffect(() => {
    if (isShown) focusWhenNothingFocused(regionRef.current);
  }, [isShown]);

  return (
    <div
      className={cn(
        "rounded-lg outline-none not-empty:mb-5 not-empty:focus-visible:ring-3 not-empty:focus-visible:ring-ring/50",
        className,
      )}
      ref={regionRef}
      role="status"
      tabIndex={-1}
    >
      <NoticeContent onRetry={() => regionRef.current?.focus()} />
    </div>
  );
}

function NoticeBanner({ children, message }: { children?: ReactNode; message: string }) {
  return (
    <FormBanner variant="warning">
      <p>{message}</p>
      {children}
    </FormBanner>
  );
}

function NoticeContent({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("auth.session");
  const tCommon = useTranslations("common.contentState");
  const status = useAuthStore((state) => state.status);
  const retryRefresh = useRetrySessionRefresh();
  const retrySignOut = useLogout();

  if (retryRefresh.isPending) return <NoticeBanner message={t("checking")} />;
  if (retrySignOut.isPending) return <NoticeBanner message={t("signingOut")} />;

  switch (status) {
    case "authenticated":
    case "loading":
    case "unauthenticated":
      return null;
    case "expired":
      return <NoticeBanner message={t("expired")} />;
    case "recovering":
      return (
        <NoticeBanner message={t("refreshFailed")}>
          <NoticeRetryButton
            label={tCommon("tryAgain")}
            onRetry={() => {
              onRetry();
              retryRefresh.mutate();
            }}
          />
        </NoticeBanner>
      );
    case "sign-out-unconfirmed":
      return (
        <NoticeBanner message={t("signOutUnconfirmed")}>
          <NoticeRetryButton
            label={t("retrySignOut")}
            onRetry={() => {
              onRetry();
              retrySignOut.mutate();
            }}
          />
        </NoticeBanner>
      );
    case "signing-out":
      return <NoticeBanner message={t("signingOut")} />;
    default:
      return assertNever(status);
  }
}

function NoticeRetryButton({ label, onRetry }: { label: string; onRetry: () => void }) {
  return (
    <Button
      className="w-full max-sm:min-h-11 sm:w-auto"
      onClick={onRetry}
      size="sm"
      type="button"
      variant="outline"
    >
      {label}
    </Button>
  );
}
