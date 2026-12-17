"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import type { EmptyStateEntry } from "@/lib/empty-states";

import { BooksArchive } from "@/features/books";

type PublisherBooksCatalogProps = {
  publisherId: string;
  sidebar?: ReactNode;
};

export function PublisherBooksCatalog({ publisherId, sidebar }: PublisherBooksCatalogProps) {
  const t = useTranslations("publishers.details.catalog");

  const emptyState: EmptyStateEntry = {
    desc: t("empty.description"),
    illu: "empty-all-books",
    illuSize: "lg",
    title: t("empty.title"),
  };

  const errorState: EmptyStateEntry = {
    desc: t("error.description"),
    illu: "error-generic",
    primary: { icon: "refresh", label: t("error.retry") },
    title: t("error.title"),
  };

  return (
    <BooksArchive
      emptyState={emptyState}
      errorState={errorState}
      publisherContext={{ publisherId }}
      scope="all"
      sidebar={sidebar}
    />
  );
}
