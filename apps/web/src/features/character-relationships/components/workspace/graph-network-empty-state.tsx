"use client";

import type { BookView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import type { EmptyStateIllustration } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { toCharacterBookContext, useBookCharacterSummary } from "@/features/characters";
import { useRouter } from "@/i18n/navigation";

import type { GraphPresentationEmpty } from "../../model/workspace/graph-workspace-presentation";

import { getBookCharactersListPath } from "../../model/workspace/graph-workspace-routes";

const GRAPH_NETWORK_EMPTY = {
  illustration: {
    noCharacters: "empty-characters",
    noLinks: "character-relationships/connection",
  },
} as const satisfies { illustration: Record<string, EmptyStateIllustration> };

type GraphNetworkEmptyStateProps = {
  book: BookView;
  empty: GraphPresentationEmpty;
  onResetFilters: () => void;
};

export function GraphNetworkEmptyState({
  book,
  empty,
  onResetFilters,
}: GraphNetworkEmptyStateProps) {
  const t = useTranslations("relationships.workspace.network.states");

  if (empty === "filteredEmpty") {
    return (
      <EmptyFrame announcement={null}>
        <EmptyState
          onPrimary={onResetFilters}
          state={{
            desc: t("filtered.description"),
            illu: "empty-search",
            primary: { icon: "x", label: t("filtered.action") },
            title: t("filtered.title"),
          }}
        />
      </EmptyFrame>
    );
  }

  return <BookEmptyState book={book} />;
}

export function GraphNetworkErrorState({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("relationships.workspace.network.states.error");

  return (
    <EmptyFrame announcement={`${t("title")} ${t("description")}`}>
      <EmptyState
        onPrimary={onRetry}
        state={{
          desc: t("description"),
          illu: "error-generic",
          primary: { icon: "refresh", label: t("retry") },
          title: t("title"),
        }}
      />
    </EmptyFrame>
  );
}

function BookEmptyState({ book }: { book: BookView }) {
  const t = useTranslations("relationships.workspace.network.states");
  const router = useRouter();
  const summary = useBookCharacterSummary(book.id, toCharacterBookContext(book));
  const openCharacters = () => router.push(getBookCharactersListPath(book.id));

  if (summary.isError) return <GraphNetworkErrorState onRetry={() => void summary.refetch()} />;

  if (summary.data === undefined) {
    return (
      <EmptyFrame announcement={null}>
        <Skeleton aria-hidden className="flex-1 self-stretch rounded-2xl" />
      </EmptyFrame>
    );
  }

  const state = summary.data.totalVisibleCharacters === 0 ? "noCharacters" : "noLinks";
  const illustration = GRAPH_NETWORK_EMPTY.illustration[state];

  return (
    <EmptyFrame announcement={`${t(`${state}.title`)} ${t(`${state}.description`)}`}>
      <EmptyState
        onPrimary={openCharacters}
        state={{
          desc: t(`${state}.description`),
          illu: illustration,
          primary: { icon: "arrow-left", label: t(`${state}.action`) },
          title: t(`${state}.title`),
        }}
      />
    </EmptyFrame>
  );
}

function EmptyFrame({
  announcement,
  children,
}: {
  announcement: Nullable<string>;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-80 flex-1 items-center justify-center rounded-2xl border border-border bg-card shadow-soft">
      <p className="sr-only" role="status">
        {announcement}
      </p>
      {children}
    </div>
  );
}
