import type { ListsListParams } from "../model/lists-query";

const LISTS_ROOT = "/api/lists";
const LISTS_INDEX = [LISTS_ROOT, "list"] as const;
const LISTS_DETAILS = [LISTS_ROOT, "detail"] as const;
const LISTS_OVERVIEWS = [LISTS_ROOT, "overview"] as const;
const LISTS_MEMBERSHIPS = [LISTS_ROOT, "membership", "write"] as const;
const LISTS_MOVES = [LISTS_ROOT, "move"] as const;

export const listKeys = {
  deletionPreview: (id: string) => [LISTS_ROOT, "deletion-preview", id] as const,
  detail: (id: string) => [...LISTS_DETAILS, id] as const,
  details: LISTS_DETAILS,
  edit: (id: string) => [LISTS_ROOT, "edit", id] as const,
  facets: (id: string) => [LISTS_ROOT, "facets", id] as const,
  index: LISTS_INDEX,
  list: (params: ListsListParams) => [...LISTS_INDEX, params] as const,
  membership: (listId: string) => [...LISTS_MEMBERSHIPS, { listId }] as const,
  memberships: LISTS_MEMBERSHIPS,
  move: (listId: string) => [...LISTS_MOVES, { listId }] as const,
  moves: LISTS_MOVES,
  name: (id: string) => [LISTS_ROOT, "name", id] as const,
  overview: (id: string) => [...LISTS_OVERVIEWS, id] as const,
  overviews: LISTS_OVERVIEWS,
  related: (id: string) => [LISTS_ROOT, "related", id] as const,
  root: [LISTS_ROOT] as const,
  search: (search: string) => [LISTS_ROOT, "search", search] as const,
  summary: [LISTS_ROOT, "summary"] as const,
};
