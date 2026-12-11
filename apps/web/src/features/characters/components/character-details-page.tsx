"use client";

import type { BookCharacterView, CharacterRevealFieldKey, Nullable } from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { parseAsString, useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import type { CharacterRelationshipScope } from "@/features/character-relationships";

import { UiIcon } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCharacterRelationshipSummary,
  useRelationshipListSearch,
} from "@/features/character-relationships";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

import type { CharacterFactsSummary } from "../api/character-facts-summary";
import type { AppearanceListState } from "./character-appearances";

import { characterDetailsQueryOptions, useCharacterDetails } from "../api/use-character-details";
import { useCharacterFactsInfinite } from "../api/use-character-facts-infinite";
import { sortAppearances } from "../model/character-appearances";
import {
  canonicalCharacterDetailsHref,
  type CharacterDetailsMode,
  isUnavailableContextError,
  resolveCharacterDetailsMode,
  resolveCharacterDetailsRequest,
} from "../model/character-details-context";
import {
  CHARACTER_GLOBAL_VIEW,
  getBookCharactersPath,
  getCharacterDetailsPath,
} from "../model/character-routes";
import {
  addRevealKey,
  type CharacterRevealControl,
  findRevealFocusTarget,
  isFieldHidden,
} from "../model/character-spoiler";
import {
  useCharacterDetailsTab,
  useCharacterFactsSearch,
} from "../model/use-character-details-query";
import { showsCharacterRail, useCharacterHubLayout } from "../model/use-character-hub-layout";
import { CharacterHub } from "./character-hub";
import { CharacterUnavailableContext } from "./character-unavailable-context";
import { CharactersErrorState } from "./characters-error-state";

type BookContextViewProps = Omit<ContextViewProps, "facts" | "mode"> & {
  mode: Extract<CharacterDetailsMode, { kind: "book" }>;
};

type CharacterDetailsPageProps = {
  characterId: string;
};

type ContextViewProps = {
  appearances: BookCharacterView[];
  characterId: string;
  facts: CharacterFactsSummary;
  listState: AppearanceListState;
  mode: CharacterDetailsMode;
  onListStateChange: (next: AppearanceListState) => void;
};

type RevealState = {
  confirmed: CharacterRevealFieldKey[];
  pending: Nullable<CharacterRevealFieldKey>;
};

const DETAILS_SKELETON = {
  statCount: 4,
} as const;

const INITIAL_LIST_STATE: AppearanceListState = { expanded: false, mobileOpen: false };

export function CharacterDetailsPage({ characterId }: CharacterDetailsPageProps) {
  const router = useRouter();
  const [bookId] = useQueryState("bookId", parseAsString);
  const [view] = useQueryState("view", parseAsString);
  const [tab] = useCharacterDetailsTab();
  const [q] = useCharacterFactsSearch();
  const relationshipSearch = useRelationshipListSearch();
  const request = resolveCharacterDetailsRequest({ bookId, view });
  const canonicalHref = canonicalCharacterDetailsHref({
    characterId,
    search: { bookId, q, relationshipSearch, tab, view },
  });

  useEffect(() => {
    if (canonicalHref !== null) router.replace(canonicalHref);
  }, [canonicalHref, router]);

  if (request.kind === "invalid-book") {
    return <CharacterUnavailableContext characterId={characterId} />;
  }

  return <CharacterDetailsLoader characterId={characterId} key={characterId} request={request} />;
}

function BookCharacterDetailsContextView({ mode, ...props }: BookContextViewProps) {
  const scope = { bookId: mode.bookId, characterId: props.characterId };
  const facts = useCharacterFactsInfinite({ ...scope, q: "" });

  return (
    <CharacterDetailsContextView {...props} facts={{ facts, kind: "book", scope }} mode={mode} />
  );
}

function CharacterDetailsContextView({
  appearances,
  characterId,
  facts,
  listState,
  mode,
  onListStateChange,
}: ContextViewProps) {
  const t = useTranslations("characters.page");
  const tToast = useTranslations("characters.toast");
  const queryClient = useQueryClient();
  const hubLayout = useCharacterHubLayout();
  const focusRequest = useRef<Nullable<CharacterRevealFieldKey>>(null);
  const [revealState, setRevealState] = useState<RevealState>({ confirmed: [], pending: null });

  const contextBookId = mode.kind === "book" ? mode.bookId : undefined;
  const relationshipScope = {
    characterId,
    contextBookId: contextBookId ?? null,
    kind: "character",
  } satisfies CharacterRelationshipScope;
  const requestedKeys =
    revealState.pending === null
      ? revealState.confirmed
      : addRevealKey(revealState.confirmed, revealState.pending);
  const details = useCharacterDetails({
    characterId,
    contextBookId,
    keepsPreviousData: true,
    revealFieldIds: revealState.confirmed,
  });
  useCharacterDetails({
    characterId,
    contextBookId,
    enabled: revealState.pending !== null,
    revealFieldIds: requestedKeys,
  });
  const relationshipSummary = useCharacterRelationshipSummary(relationshipScope);

  useEffect(() => {
    const requested = focusRequest.current;
    if (requested === null || revealState.pending !== null || details.data === undefined) return;
    focusRequest.current = null;
    const container = hubLayout.element;
    if (isFieldHidden(details.data.hiddenFields, requested) || container === null) return;
    findRevealFocusTarget(container, requested)?.focus();
  }, [details.data, hubLayout.element, revealState.pending]);

  async function revealField(field: CharacterRevealFieldKey): Promise<boolean> {
    if (revealState.pending !== null || revealState.confirmed.includes(field)) return false;
    const target = addRevealKey(revealState.confirmed, field);
    focusRequest.current = field;
    setRevealState({ confirmed: revealState.confirmed, pending: field });
    try {
      await queryClient.fetchQuery(
        characterDetailsQueryOptions({ characterId, contextBookId, revealFieldIds: target }),
      );
      setRevealState({ confirmed: target, pending: null });
      return true;
    } catch {
      toast.error(tToast("revealError"));
      setRevealState((current) => ({ ...current, pending: null }));
      return false;
    }
  }

  function concealField(field: CharacterRevealFieldKey) {
    setRevealState((current) => ({
      ...current,
      confirmed: current.confirmed.filter((key) => key !== field),
    }));
  }

  if (details.isPending) return <DetailsSkeleton />;

  if (details.isError) {
    if (mode.kind === "book" && isUnavailableContextError(details.error)) {
      return <CharacterUnavailableContext characterId={characterId} />;
    }
    return <CharactersErrorState onRetry={() => void details.refetch()} />;
  }

  const character = details.data;
  const appearance =
    mode.kind === "book"
      ? character.appearances.find((entry) => entry.bookId === mode.bookId)
      : undefined;

  if (mode.kind === "book" && appearance === undefined) {
    return <CharacterUnavailableContext characterId={characterId} />;
  }

  const reveal: CharacterRevealControl = {
    conceal: concealField,
    isRevealed: (field) => revealState.confirmed.includes(field),
    onReveal: revealField,
    pending: revealState.pending,
  };
  const hubProps = {
    appearance,
    appearances,
    character,
    facts,
    layout: hubLayout.layout,
    layoutRef: hubLayout.ref,
    listState,
    mode,
    onListStateChange,
    relationshipScope,
    relationshipSummary,
    reveal,
  };

  return (
    <div className="flex flex-col gap-4">
      <Link
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        href={mode.kind === "book" ? getBookCharactersPath(mode.bookId) : "/my-library"}
      >
        <UiIcon name="chevron-left" size={16} />
        {mode.kind === "book" ? t("backToBook") : t("backToLibrary")}
      </Link>

      <CharacterHub {...hubProps} />
    </div>
  );
}

function CharacterDetailsLoader({
  characterId,
  request,
}: {
  characterId: string;
  request: CharacterDetailsMode;
}) {
  const router = useRouter();
  const [tab] = useCharacterDetailsTab();
  const [q] = useCharacterFactsSearch();
  const relationshipSearch = useRelationshipListSearch();
  const [listState, setListState] = useState<AppearanceListState>(INITIAL_LIST_STATE);
  const base = useCharacterDetails({ characterId });

  const mode =
    base.data === undefined
      ? null
      : resolveCharacterDetailsMode({ appearances: base.data.appearances, request });
  const smartBookHref =
    request.kind === "smart" && mode?.kind === "book"
      ? getCharacterDetailsPath({ bookId: mode.bookId, characterId, q, relationshipSearch, tab })
      : null;

  useEffect(() => {
    if (smartBookHref !== null) router.replace(smartBookHref);
  }, [router, smartBookHref]);

  if (base.isPending) return <DetailsSkeleton />;

  if (base.isError) {
    return <CharactersErrorState onRetry={() => void base.refetch()} />;
  }

  if (mode === null) return <CharacterUnavailableContext characterId={characterId} />;

  const contextViewProps = {
    appearances: sortAppearances(base.data.appearances),
    characterId,
    listState,
    onListStateChange: setListState,
  };

  if (mode.kind === "book") {
    return <BookCharacterDetailsContextView {...contextViewProps} key={mode.bookId} mode={mode} />;
  }

  return (
    <CharacterDetailsContextView
      {...contextViewProps}
      facts={{ kind: "global" }}
      key={CHARACTER_GLOBAL_VIEW}
      mode={mode}
    />
  );
}

function DetailsSkeleton() {
  const { layout, ref: layoutRef } = useCharacterHubLayout();
  const [tab] = useCharacterDetailsTab();
  const showsRail = showsCharacterRail({ layout, tab });
  const stats = Array.from({ length: DETAILS_SKELETON.statCount }, (_, index) => (
    <Skeleton className="h-13 rounded-lg" key={index} />
  ));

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
                <div className="hidden gap-2 @xl:grid @xl:grid-cols-4">{stats}</div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1 @xl:hidden">{stats}</div>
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
