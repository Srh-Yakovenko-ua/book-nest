"use client";

import type { Nullable, TrashEntityType } from "@app/shared";

import { TRASH_PAGE_SIZE_DEFAULT, TrashEntityTypeSchema } from "@app/shared";
import { parseAsInteger, parseAsStringLiteral, useQueryStates } from "nuqs";

import type { TrashControllerListParams } from "@/shared/api/generated/model";

const FIRST_PAGE = 1;

const trashQueryParsers = {
  page: parseAsInteger.withDefault(FIRST_PAGE),
  type: parseAsStringLiteral(TrashEntityTypeSchema.options),
};

export type TrashQuery = {
  listParams: TrashControllerListParams;
  page: number;
  setPage: (page: number) => void;
  setType: (type: Nullable<TrashEntityType>) => void;
  type: Nullable<TrashEntityType>;
};

export function useTrashQuery(): TrashQuery {
  const [state, setState] = useQueryStates(trashQueryParsers);
  const page = Math.max(FIRST_PAGE, state.page);

  return {
    listParams: {
      entityType: state.type ?? undefined,
      pageNumber: page,
      pageSize: TRASH_PAGE_SIZE_DEFAULT,
    },
    page,
    setPage: (next) => void setState({ page: next > FIRST_PAGE ? next : null }),
    setType: (next) => void setState({ page: null, type: next }),
    type: state.type,
  };
}
