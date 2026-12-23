import type { Metadata } from "next";

import { type ReactNode, Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { HistorySentinelCleanup } from "@/components/history-sentinel-cleanup";
import { AuthGuard, GuardFallback, SessionNotice } from "@/features/auth";
import { BookFormDraftCleanup } from "@/features/books";
import { RealtimeProvider } from "@/features/realtime";
import { LanguageSync } from "@/features/settings";

export const metadata: Metadata = {
  robots: { follow: false, index: false },
};

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <BookFormDraftCleanup />
      <Suspense fallback={<GuardFallback />}>
        <AuthGuard>
          <RealtimeProvider>
            <LanguageSync />
            <HistorySentinelCleanup />
            <AppShell>
              <SessionNotice className="sticky top-(--shell-header-height) z-20 mx-5 not-empty:mt-4 md:mx-8 lg:mx-12" />
              {children}
            </AppShell>
          </RealtimeProvider>
        </AuthGuard>
      </Suspense>
    </>
  );
}
