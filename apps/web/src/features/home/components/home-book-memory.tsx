"use client";

import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";
import { assertNever } from "@/lib/assert-never";

import type { HomeMemorySelection } from "../model/home-memory";
import type { HomeSectionRetry } from "./home-section-error";

import { HomeMemoryFrame } from "./home-memory-frame";
import { HomeMemoryNote } from "./home-memory-note";
import { HomeMemoryQuote } from "./home-memory-quote";
import { HomeSectionError } from "./home-section-error";
import { HomeStaleNotice } from "./home-stale-notice";

export type HomeBookMemoryState = Exclude<HomeMemorySelection, { kind: "hidden" }>;

type HomeBookMemoryProps = {
  isRetrying: boolean;
  isStale: boolean;
  onRetry: () => void;
  selection: HomeBookMemoryState;
};

export function HomeBookMemory({ isRetrying, isStale, onRetry, selection }: HomeBookMemoryProps) {
  const retry = { buttonRef: null, isRetrying, onRetry };
  const notice = isStale ? <HomeStaleNotice {...retry} /> : null;

  switch (selection.kind) {
    case "error":
      return <MemoryError retry={retry} />;
    case "loading":
      return <MemorySkeleton />;
    case "note":
      return (
        <HomeMemoryNote
          key={selection.memory.impressionKey}
          memory={selection.memory}
          notice={notice}
        />
      );
    case "quote":
      return <HomeMemoryQuote key={selection.quote.id} notice={notice} quote={selection.quote} />;
    default:
      return assertNever(selection);
  }
}

function MemoryError({ retry }: { retry: HomeSectionRetry }) {
  const t = useTranslations("home.memory.error");

  return (
    <HomeMemoryFrame>
      <HomeSectionError retry={{ ...retry, label: t("retry") }} title={t("title")} />
    </HomeMemoryFrame>
  );
}

function MemorySkeleton() {
  return (
    <HomeMemoryFrame>
      <div aria-busy className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-9/12" />
        <Skeleton className="mt-2 h-4 w-1/2" />
      </div>
    </HomeMemoryFrame>
  );
}
