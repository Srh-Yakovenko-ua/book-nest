"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { focusWhenNothingFocused } from "@/lib/focus-on-mount";

import { useRetrySessionRefresh } from "../api/use-retry-session-refresh";

export function SessionRecovery() {
  const t = useTranslations("auth.session");
  const tCommon = useTranslations("common.contentState");
  const retry = useRetrySessionRefresh();
  const messageRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => focusWhenNothingFocused(messageRef.current), []);

  function tryAgain() {
    messageRef.current?.focus();
    retry.mutate();
  }

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <p
        className="rounded-md text-base text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        ref={messageRef}
        role="status"
        tabIndex={-1}
      >
        {t(retry.isPending ? "checking" : "refreshFailed")}
      </p>
      <Button
        className="w-full max-sm:min-h-11 sm:w-auto"
        loading={retry.isPending}
        onClick={tryAgain}
      >
        {tCommon("tryAgain")}
      </Button>
    </div>
  );
}
