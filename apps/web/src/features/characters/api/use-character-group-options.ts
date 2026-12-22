import type { Nullable } from "@app/shared";
import type { z } from "zod";

import { CharacterGroupDetailsViewSchema, PaginatedCharacterGroupSummarySchema } from "@app/shared";
import { keepPreviousData, useInfiniteQuery, useQueries } from "@tanstack/react-query";

import {
  characterGroupsControllerGetById,
  characterGroupsControllerList,
} from "@/shared/api/generated/endpoints/character-groups/character-groups";

import { characterKeys } from "./character-keys";

type CharacterGroupsPage = z.infer<typeof PaginatedCharacterGroupSummarySchema>;

const GROUP_OPTIONS_PAGE_SIZE = 50;

export function useCharacterGroupNames(ids: readonly string[]): {
  isPending: boolean;
  names: ReadonlyMap<string, Nullable<string>>;
} {
  const groups = useCharacterGroupOptions({ enabled: ids.length > 0, search: "" });
  const loadedNames = new Map((groups.data ?? []).map((group) => [group.id, group.name] as const));
  const missingIds = groups.isPending ? [] : ids.filter((id) => !loadedNames.has(id));
  const details = useQueries({
    queries: missingIds.map((id) => ({
      queryFn: async ({ signal }: { signal: AbortSignal }): Promise<Nullable<string>> => {
        const response = await characterGroupsControllerGetById(id, undefined, { signal });
        return CharacterGroupDetailsViewSchema.parse(response).name;
      },
      queryKey: characterKeys.groupName(id),
    })),
  });
  const resolvedNames = details.flatMap(({ data }, index) => {
    const id = missingIds[index];
    return id === undefined || data === undefined ? [] : [[id, data] as const];
  });

  return {
    isPending: ids.length > 0 && (groups.isPending || details.some((detail) => detail.isPending)),
    names: new Map([...loadedNames, ...resolvedNames]),
  };
}

export function useCharacterGroupOptions({
  enabled,
  search,
}: {
  enabled: boolean;
  search: string;
}) {
  const trimmed = search.trim();
  const params = {
    pageSize: GROUP_OPTIONS_PAGE_SIZE,
    q: trimmed.length > 0 ? trimmed : undefined,
  };

  return useInfiniteQuery({
    enabled,
    getNextPageParam: (lastPage: CharacterGroupsPage) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    queryFn: async ({ pageParam, signal }): Promise<CharacterGroupsPage> =>
      PaginatedCharacterGroupSummarySchema.parse(
        await characterGroupsControllerList({ ...params, pageNumber: pageParam }, { signal }),
      ),
    queryKey: characterKeys.groupOptions(params),
    select: (data) => data.pages.flatMap((page) => page.items),
  });
}
