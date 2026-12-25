"use client";

import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";

import { type NoResultsReset, useNoResultsResetAction } from "../model/use-no-results-reset-action";

type CharactersEmptyStateProps = {
  addRef?: Ref<HTMLButtonElement>;
  onAdd: () => void;
  reach: "book" | "readingScope";
};

type CharactersNoResultsProps = {
  reset: NoResultsReset;
};

const EMPTY_TITLE_KEY = {
  book: "title",
  readingScope: "readingScope.title",
} as const satisfies Record<CharactersEmptyStateProps["reach"], string>;

export function CharactersEmptyState({ addRef, onAdd, reach }: CharactersEmptyStateProps) {
  const t = useTranslations("characters.empty");

  const state: EmptyStateEntry = {
    desc: t("description"),
    illu: "empty-characters",
    primary: { icon: "plus", label: t("add") },
    title: t(EMPTY_TITLE_KEY[reach]),
  };

  return <EmptyState onPrimary={onAdd} place="section" primaryRef={addRef} state={state} />;
}

export function CharactersNoResults({ reset }: CharactersNoResultsProps) {
  const t = useTranslations("characters.noResults");
  const primary = useNoResultsResetAction(reset.kind);

  const state: EmptyStateEntry = {
    desc: t("description"),
    illu: "empty-search",
    primary,
    title: t("title"),
  };

  return <EmptyState onPrimary={reset.onReset} place="section" state={state} />;
}
