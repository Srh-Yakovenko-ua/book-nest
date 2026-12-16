"use client";

import { useTranslations } from "next-intl";

import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { BooksControllerListSort } from "@/shared/api/generated/model";

import { LIBRARY_SORT_ORDER } from "../model/library-query";

type LibrarySortGroup =
  "author" | "date" | "favorite_added" | "pages" | "rating" | "title" | "year";

const LIBRARY_SORT_GROUP = {
  author_asc: "author",
  author_desc: "author",
  created_asc: "date",
  created_desc: "date",
  favorite_added_asc: "favorite_added",
  favorite_added_desc: "favorite_added",
  pages_asc: "pages",
  pages_desc: "pages",
  rating_asc: "rating",
  rating_desc: "rating",
  title_asc: "title",
  title_desc: "title",
  updated_desc: "date",
  year_asc: "year",
  year_desc: "year",
} as const satisfies Record<BooksControllerListSort, LibrarySortGroup>;

export function useLibrarySortOptions(): CollectionSortOption<BooksControllerListSort>[] {
  const t = useTranslations("books.library.sort");

  return LIBRARY_SORT_ORDER.map((value) => {
    const group = LIBRARY_SORT_GROUP[value];
    return {
      groupKey: group,
      groupLabel: t(`mobile.groups.${group}`),
      label: t(`options.${value}`),
      mobileLabel: t(`mobile.options.${value}`),
      triggerLabel: t(`mobile.trigger.${value}`),
      value,
    };
  });
}
