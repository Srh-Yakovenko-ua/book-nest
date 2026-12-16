"use client";

import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import {
  ListDetailsControllerDetailOwnerItem,
  ListDetailsControllerDetailTab,
} from "@/shared/api/generated/model";

import type { ListDetailQueryState } from "./list-detail-query";
import type { UseListDetailQueryResult } from "./use-list-detail-query";

import { activeListQuickFilter } from "./list-quick-filters";

type UseListDetailChipsOptions = {
  authorName: (id: string) => string;
  genreName: (key: string) => string;
  setState: UseListDetailQueryResult["setState"];
  state: ListDetailQueryState;
};

export function useListDetailChips({
  authorName,
  genreName,
  setState,
  state,
}: UseListDetailChipsOptions): ActiveFilterChip[] {
  const t = useTranslations("books.library.activeFilters");
  const tFilters = useTranslations("lists.details.filters");
  const tQuick = useTranslations("lists.details.quickFilters");
  const tStatus = useTranslations("books.readingStatus.options");
  const tOwner = useTranslations("books.ownershipStatus.options");
  const tFormat = useTranslations("books.format.options");

  const chips: ActiveFilterChip[] = [];
  const isPresetActive = activeListQuickFilter(state) !== null;
  const unrepresented = isPresetActive ? withoutQuickPresetFields(state) : state;

  if (unrepresented.tab !== ListDetailsControllerDetailTab.all) {
    chips.push({
      key: `tab:${unrepresented.tab}`,
      label: tQuick(unrepresented.tab),
      onRemove: () => void setState({ tab: null }),
    });
  }

  for (const value of unrepresented.status) {
    chips.push({
      key: `status:${value}`,
      label: tStatus(value),
      onRemove: () => void setState({ status: withoutValue(state.status, value) }),
    });
  }

  for (const value of state.owner) {
    chips.push({
      key: `owner:${value}`,
      label:
        value === ListDetailsControllerDetailOwnerItem.none
          ? tFilters("ownership.none")
          : tOwner(value),
      onRemove: () => void setState({ owner: withoutValue(state.owner, value) }),
    });
  }

  for (const value of state.format) {
    chips.push({
      key: `format:${value}`,
      label: tFormat(value),
      onRemove: () => void setState({ format: withoutValue(state.format, value) }),
    });
  }

  for (const value of state.author) {
    chips.push({
      key: `author:${value}`,
      label: t("author", { name: authorName(value) }),
      onRemove: () => void setState({ author: withoutValue(state.author, value) }),
    });
  }

  for (const value of state.genre) {
    chips.push({
      key: `genre:${value}`,
      label: genreName(value),
      onRemove: () => void setState({ genre: withoutValue(state.genre, value) }),
    });
  }

  if (unrepresented.bookType !== null) {
    chips.push({
      key: "bookType",
      label: tFilters(`bookType.${unrepresented.bookType}`),
      onRemove: () => void setState({ bookType: null }),
    });
  }

  if (unrepresented.inQueue !== null) {
    chips.push({
      key: "inQueue",
      label: unrepresented.inQueue ? tFilters("queue.in") : tFilters("queue.notIn"),
      onRemove: () => void setState({ inQueue: null }),
    });
  }

  if (unrepresented.isFavorite !== null) {
    chips.push({
      key: "isFavorite",
      label: unrepresented.isFavorite ? t("favorite") : tFilters("favorite.without"),
      onRemove: () => void setState({ isFavorite: null }),
    });
  }

  return chips;
}

function withoutQuickPresetFields(state: ListDetailQueryState): ListDetailQueryState {
  return {
    ...state,
    bookType: null,
    inQueue: null,
    isFavorite: null,
    status: [],
    tab: ListDetailsControllerDetailTab.all,
  };
}

function withoutValue<TValue>(values: TValue[], removed: TValue): null | TValue[] {
  const next = values.filter((value) => value !== removed);
  return next.length === 0 ? null : next;
}
