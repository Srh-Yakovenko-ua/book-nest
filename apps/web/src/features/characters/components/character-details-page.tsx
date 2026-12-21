"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import type { CharacterRelationshipScope } from "@/features/character-relationships";

import { UiIcon } from "@/components/icons";
import { PageLoadErrorState } from "@/components/page-load-error-state";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { useCharacterRelationshipSummary } from "@/features/character-relationships";
import { Link, useRouter } from "@/i18n/navigation";
import { entityAvailabilityOf } from "@/lib/content-state";
import { focusWhenNothingFocused } from "@/lib/focus-on-mount";
import { cn } from "@/lib/utils";

import type { AppearanceListState } from "./character-appearances";

import { useCharacterFactsSummary } from "../api/character-facts-summary";
import { sortAppearances } from "../model/character-appearances";
import { mapLegacyCharacterDetailsHref } from "../model/character-legacy-routes";
import { useCharacterHubLayout } from "../model/use-character-hub-layout";
import { CharacterHub } from "./character-hub";
import { CharacterUnavailableState } from "./character-unavailable-state";
import { useRevealedCharacterDetails } from "./use-revealed-character-details";

type CharacterDetailsPageProps = {
  characterId: string;
};

const DETAILS_SKELETON = {
  statCount: 5,
} as const;

const INITIAL_LIST_STATE: AppearanceListState = { mobileOpen: false };

export function CharacterDetailsPage({ characterId }: CharacterDetailsPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const legacyHref = mapLegacyCharacterDetailsHref({ characterId, search: searchParams });

  useEffect(() => {
    if (legacyHref !== null) router.replace(legacyHref);
  }, [legacyHref, router]);

  if (legacyHref !== null) return <DetailsSkeleton />;

  return <CharacterDetailsLoader characterId={characterId} key={characterId} />;
}

function CharacterDetailsLoader({ characterId }: CharacterDetailsPageProps) {
  const t = useTranslations("characters.page");
  const hubLayout = useCharacterHubLayout();
  const facts = useCharacterFactsSummary(characterId);
  const [listState, setListState] = useState<AppearanceListState>(INITIAL_LIST_STATE);
  const [retriedFirstLoad, setRetriedFirstLoad] = useState(false);
  const globalRelationshipScope = {
    characterId,
    contextBookId: null,
    kind: "character",
  } satisfies CharacterRelationshipScope;
  const { announcement, details, reveal } = useRevealedCharacterDetails({
    characterId,
    focusContainer: hubLayout.element,
  });
  const relationshipSummary = useCharacterRelationshipSummary(globalRelationshipScope);

  if (details.isPending) return <DetailsSkeleton />;

  const availability = entityAvailabilityOf({ error: details.error, id: characterId });

  if (availability !== "available") {
    return <CharacterUnavailableState availability={availability} headingLevel={1} />;
  }

  if (details.isLoadingError) {
    return (
      <PageLoadErrorState
        description={t("loadErrorDescription")}
        isRetrying={details.isFetching}
        onRetry={() => {
          setRetriedFirstLoad(true);
          void details.refetch();
        }}
        recoveryHref="/my-library"
        recoveryLabel={t("backToLibrary")}
        retryButtonRef={retriedFirstLoad ? focusWhenNothingFocused : undefined}
        title={t("loadErrorTitle")}
      />
    );
  }

  const hubProps = {
    appearances: sortAppearances(details.data.appearances),
    character: details.data,
    facts,
    layout: hubLayout.layout,
    layoutRef: hubLayout.ref,
    listState,
    onListStateChange: setListState,
    relationshipSummary,
    reveal,
    titleRef: retriedFirstLoad ? focusWhenNothingFocused : undefined,
  };

  return (
    <div className="flex flex-col gap-4">
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <Link
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        href="/my-library"
      >
        <UiIcon name="chevron-left" size={16} />
        {t("backToLibrary")}
      </Link>

      <RefetchErrorBanner
        state={
          details.isRefetchError
            ? { isRetrying: details.isRefetching, onRetry: () => void details.refetch() }
            : null
        }
      />

      <CharacterHub {...hubProps} />
    </div>
  );
}

function DetailsSkeleton() {
  const { layout, ref: layoutRef } = useCharacterHubLayout();
  const showsRail = layout === "wide";
  const stats = (
    <div className="@container">
      <div className="grid grid-cols-2 gap-1 @lg:grid-cols-5">
        {Array.from({ length: DETAILS_SKELETON.statCount }, (_, index) => (
          <Skeleton className="h-13 rounded-lg" key={index} />
        ))}
      </div>
    </div>
  );

  return (
    <div aria-busy className="flex flex-col gap-4" role="status">
      <Skeleton className="h-5 w-40" />
      <div
        className={cn(
          "grid gap-6",
          showsRail && "grid-cols-[minmax(0,1fr)_20rem] items-start gap-8",
        )}
        ref={layoutRef}
      >
        <div className="flex min-w-0 flex-col gap-4">
          <div className="@container rounded-2xl border border-border p-4 sm:p-6">
            <div className="flex gap-4 sm:gap-6">
              <Skeleton className="aspect-[3/4] w-24 shrink-0 rounded-xl sm:w-32" />
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <Skeleton className="h-8 w-2/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <div className="hidden @xl:block">{stats}</div>
              </div>
            </div>
            <div className="mt-3 @xl:hidden">{stats}</div>
          </div>
          <Skeleton className="h-10 w-full rounded-lg" />
          <div className="flex flex-col gap-5">
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        </div>
        {showsRail ? (
          <div className="flex flex-col gap-5">
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
