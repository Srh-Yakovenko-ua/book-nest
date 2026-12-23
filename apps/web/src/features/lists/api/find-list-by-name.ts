import type { CustomListCard, Nullable } from "@app/shared";

import { normalizeName, PaginatedCustomListsSchema } from "@app/shared";

import { listsControllerSearch } from "@/shared/api/generated/endpoints/lists/lists";

const NAME_LOOKUP_PAGE_SIZE = 50;

export async function findListByName(name: string): Promise<Nullable<CustomListCard>> {
  const wanted = normalizeName(name);
  let pageNumber = 1;
  let pagesCount = 1;

  while (pageNumber <= pagesCount) {
    const response = await listsControllerSearch({
      pageNumber,
      pageSize: NAME_LOOKUP_PAGE_SIZE,
      search: wanted,
    });
    const page = PaginatedCustomListsSchema.parse(response);
    const match = page.items.find((list) => normalizeName(list.name) === wanted);
    if (match !== undefined) return match;
    pagesCount = page.pagesCount;
    pageNumber += 1;
  }
  return null;
}
