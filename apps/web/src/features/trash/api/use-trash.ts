import type { PaginatedTrash, TrashSummaryView } from "@app/shared";

import { PaginatedTrashSchema, TrashSummaryViewSchema } from "@app/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { TrashControllerListParams } from "@/shared/api/generated/model";

import {
  trashControllerList,
  trashControllerSummary,
} from "@/shared/api/generated/endpoints/trash/trash";

import { trashKeys } from "./trash-keys";

export function useTrashList(params: TrashControllerListParams) {
  return useQuery({
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<PaginatedTrash> =>
      PaginatedTrashSchema.parse(await trashControllerList(params, { signal })),
    queryKey: trashKeys.list(params),
  });
}

export function useTrashSummary() {
  return useQuery({
    queryFn: async ({ signal }): Promise<TrashSummaryView> =>
      TrashSummaryViewSchema.parse(await trashControllerSummary({ signal })),
    queryKey: trashKeys.summary,
  });
}
