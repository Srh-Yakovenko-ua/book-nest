"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Multiselect } from "@/components/ui/multiselect";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

import type { ListDraft } from "../model/book-organization-fields";

import { useListNames, useListsSearch } from "../api/use-lists-search";
import {
  BOOK_LIST_IDS_MAX,
  draftListValue,
  isDraftListValue,
  splitListSelection,
} from "../model/book-organization-fields";
import { resolveLookup } from "../model/resolve-lookup";
import { LookupStatus } from "./lookup-status";

const SEARCH_DEBOUNCE_MS = 250;

type ListMultiselectProps = {
  describedBy?: string;
  disabled?: boolean;
  drafts: ListDraft[];
  id: string;
  listIds: string[];
  onChange: (next: { listIds: string[]; newLists: ListDraft[] }) => void;
};

export function ListMultiselect({
  describedBy,
  disabled,
  drafts,
  id,
  listIds,
  onChange,
}: ListMultiselectProps) {
  const t = useTranslations("books.organization");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const [term, setTerm] = useState("");
  const [pickedNames, setPickedNames] = useState<ReadonlyMap<string, string>>(new Map());
  const debouncedTerm = useDebouncedValue(term, SEARCH_DEBOUNCE_MS);
  const search = useListsSearch(debouncedTerm);
  const lists = search.data ?? [];
  const lookup = resolveLookup({ debouncedTerm, itemCount: lists.length, query: search, term });

  const knownNames = new Map([
    ...pickedNames,
    ...lists.map((list) => [list.id, list.name] as const),
  ]);
  const missingIds = search.isPending ? [] : listIds.filter((listId) => !knownNames.has(listId));
  const resolvedNames = useListNames(missingIds);
  const isAtMax = listIds.length + drafts.length >= BOOK_LIST_IDS_MAX;
  const draftOptions = drafts.map((draft) => ({
    label: draft.name,
    value: draftListValue(draft.name),
  }));
  const matchingDrafts = draftOptions.filter(({ label }) =>
    label.toLowerCase().includes(term.trim().toLowerCase()),
  );

  function nameOf(listId: string): string {
    const name = knownNames.get(listId) ?? resolvedNames.get(listId);
    if (name === undefined) return tCommon("loading");
    return name ?? tUnavailable("value");
  }

  function emptyText(): Nullable<string> {
    if (matchingDrafts.length > 0) return null;
    return term.trim() === "" ? t("listsNone") : t("listsEmpty");
  }

  function changeSelection(selection: string[]) {
    const next = splitListSelection({ drafts, selection });
    setPickedNames(
      new Map(
        next.listIds.flatMap((listId) => {
          const name = knownNames.get(listId) ?? resolvedNames.get(listId) ?? null;
          return name === null ? [] : [[listId, name] as const];
        }),
      ),
    );
    onChange({ listIds: next.listIds.slice(0, BOOK_LIST_IDS_MAX), newLists: next.newLists });
  }

  return (
    <Multiselect
      aria-describedby={describedBy}
      disabled={disabled}
      id={id}
      limitHint={isAtMax ? tCommon("picker.limitReached", { limit: BOOK_LIST_IDS_MAX }) : undefined}
      onValueChange={changeSelection}
      options={[
        ...matchingDrafts,
        ...lists.map((list) => ({
          disabled: isAtMax && !listIds.includes(list.id),
          label: list.name,
          value: list.id,
        })),
      ]}
      placeholder={t("listsPlaceholder")}
      remote={{
        hasNextPage: lookup.hasNextPage,
        isFetchingNextPage: lookup.isFetchingNextPage,
        isLocked: (value) => lookup.isStale && !isDraftListValue(value),
        onLoadMore: lookup.fetchNextPage,
        onQueryChange: setTerm,
        onRetry: lookup.hasFailed ? lookup.retry : null,
        status: (
          <LookupStatus
            emptyText={emptyText()}
            hasOptions={lists.length > 0}
            loadingText={tCommon("loading")}
            lookup={lookup}
          />
        ),
      }}
      searchPlaceholder={t("listsSearch")}
      selectedOptions={[
        ...listIds.map((listId) => ({ label: nameOf(listId), value: listId })),
        ...draftOptions,
      ]}
      value={[...listIds, ...draftOptions.map(({ value }) => value)]}
    />
  );
}
