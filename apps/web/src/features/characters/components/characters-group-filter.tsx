"use client";

import type { CharacterFacetsView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { resolveInfiniteSuggestions } from "@/lib/infinite-suggestions";

import {
  useCharacterGroupNames,
  useCharacterGroupOptions,
} from "../api/use-character-group-options";
import { characterFacetCount } from "../model/character-facet-count";

const GROUP_SEARCH_MAX_LENGTH = 100;

type CharactersGroupFilterProps = {
  counts: CharacterFacetsView["group"] | undefined;
  countsPending: boolean;
  onChange: (value: string[]) => void;
  value: string[];
};

export function CharactersGroupFilter({
  counts,
  countsPending,
  onChange,
  value,
}: CharactersGroupFilterProps) {
  const t = useTranslations("characters.catalog.filters");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const [search, setSearch] = useState("");
  const groups = useCharacterGroupOptions({ enabled: true, search });
  const selected = useCharacterGroupNames(value);
  const loaded = groups.data ?? [];
  const suggestions = resolveInfiniteSuggestions<never>({
    debouncedTerm: search,
    idle: null,
    itemCount: loaded.length,
    query: groups,
    term: search,
  });
  const hasFailed = suggestions.status === "error" || suggestions.isLoadMoreError;

  const loadedOptions = loaded.flatMap(({ id, name }) =>
    name === null
      ? []
      : [{ disabled: suggestions.isStale && !value.includes(id), label: name, value: id }],
  );
  const loadedIds = new Set(loadedOptions.map((option) => option.value));
  const options = [
    ...value.filter((id) => !loadedIds.has(id)).map((id) => ({ label: nameOf(id), value: id })),
    ...loadedOptions,
  ];

  function nameOf(id: string): string {
    const name = selected.names.get(id);
    if (typeof name === "string") return name;
    return selected.isPending ? tCommon("loading") : tUnavailable("value");
  }

  function statusText(): string {
    if (hasFailed) return tCommon("filters.loadError");
    if (suggestions.status === "loading") return tCommon("loading");
    if (suggestions.isStale) return tCommon("updating");
    if (suggestions.isFetchingNextPage) return tCommon("loadingMore");
    return loadedOptions.length === 0 ? tCommon("filters.noResults") : "";
  }

  if (suggestions.status === "empty" && search === "" && value.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("noGroups")}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <DebouncedSearchInput
        label={t("groupSearch")}
        maxLength={GROUP_SEARCH_MAX_LENGTH}
        onClear={() => setSearch("")}
        onSearch={setSearch}
        placeholder={t("groupSearch")}
        size="collection"
        value={search}
      />
      {options.length > 0 ? (
        <ChipGroup
          countsPending={countsPending}
          mode="multi"
          onValueChange={onChange}
          options={options.map((option) => ({
            ...option,
            count: characterFacetCount(counts, option.value),
          }))}
          size="sm"
          value={value}
        />
      ) : null}
      <p className="text-sm text-muted-foreground empty:sr-only" role="status">
        {statusText()}
      </p>
      {hasFailed ? (
        <Button
          className="self-start max-sm:min-h-11"
          onClick={suggestions.retry}
          size="sm"
          type="button"
          variant="secondary"
        >
          {tCommon("retry")}
        </Button>
      ) : null}
      {suggestions.hasNextPage ? (
        <Button
          className="self-start max-sm:min-h-11"
          loading={suggestions.isFetchingNextPage}
          onClick={suggestions.fetchNextPage}
          size="sm"
          type="button"
          variant="secondary"
        >
          {tCommon("picker.loadMore")}
        </Button>
      ) : null}
    </div>
  );
}
