"use client";

import type { BookView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import type { EmptyStateIllustration } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { toCharacterBookContext, useBookCharacterSummary } from "@/features/characters";
import { useRouter } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";

import type { NetworkFocusUnconfirmedReason } from "../../model/workspace/graph-network-scope";
import type { GraphPresentationEmpty } from "../../model/workspace/graph-workspace-presentation";

import { getBookCharactersListPath } from "../../model/workspace/graph-workspace-routes";

const GRAPH_NETWORK_EMPTY = {
  illustration: {
    noCharacters: "empty-characters",
    noGroups: "empty-characters",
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

  if (empty === "networkNoGroups") return <NoGroupsState bookId={book.id} />;

  return <BookEmptyState book={book} />;
}

export function GraphNetworkErrorState({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("relationships.workspace.network.states.error");

  return (
    <EmptyFrame announcement={`${t("title")} ${t("description")}`}>
      <NetworkErrorBody onRetry={onRetry} />
    </EmptyFrame>
  );
}

export function GraphNetworkFocusUnconfirmedState({
  reason,
}: {
  reason: NetworkFocusUnconfirmedReason;
}) {
  const t = useTranslations("relationships.workspace.network.states.focusUnconfirmed");
  const tError = useTranslations("relationships.workspace.network.states.error");

  switch (reason.kind) {
    case "error":
      return (
        <EmptyFrame announcement={`${tError("title")} ${tError("description")}`}>
          <NetworkErrorBody onRetry={reason.retry} />
        </EmptyFrame>
      );
    case "loading":
      return (
        <EmptyFrame announcement={t("loading")}>
          <Skeleton aria-hidden className="flex-1 self-stretch rounded-2xl" />
        </EmptyFrame>
      );
    case "partial":
      return (
        <EmptyFrame announcement={`${t("title")} ${t("description")}`}>
          <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-10 text-center">
            <h2 className="font-heading text-lg font-medium">{t("title")}</h2>
            <p className="text-sm text-muted-foreground">{t("description")}</p>
          </div>
        </EmptyFrame>
      );
    default:
      return assertNever(reason);
  }
}

function BookEmptyState({ book }: { book: BookView }) {
  const t = useTranslations("relationships.workspace.network.states");
  const router = useRouter();
  const summary = useBookCharacterSummary(book.id, toCharacterBookContext(book));
  const openCharacters = () => router.push(getBookCharactersListPath(book.id));

  if (summary.isError) {
    return (
      <EmptyFrame announcement={`${t("error.title")} ${t("error.description")}`}>
        <NetworkErrorBody onRetry={() => void summary.refetch()} />
      </EmptyFrame>
    );
  }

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

function NetworkErrorBody({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("relationships.workspace.network.states.error");

  return (
    <EmptyState
      onPrimary={onRetry}
      state={{
        desc: t("description"),
        illu: "error-generic",
        primary: { icon: "refresh", label: t("retry") },
        title: t("title"),
      }}
    />
  );
}

function NoGroupsState({ bookId }: { bookId: string }) {
  const t = useTranslations("relationships.workspace.states.networkNoGroups");
  const router = useRouter();

  return (
    <EmptyFrame announcement={`${t("title")} ${t("description")}`}>
      <EmptyState
        onPrimary={() => router.push(getBookCharactersListPath(bookId))}
        state={{
          desc: t("description"),
          illu: GRAPH_NETWORK_EMPTY.illustration.noGroups,
          primary: { icon: "arrow-left", label: t("action") },
          title: t("title"),
        }}
      />
    </EmptyFrame>
  );
}
