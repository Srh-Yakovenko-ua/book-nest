import type { CharacterFactView, Nullable } from "@app/shared";

import { CHARACTER_FACTS_PAGE_SIZE, PaginatedCharacterFactsSchema } from "@app/shared";

import { characterFactsControllerList } from "@/shared/api/generated/endpoints/characters/characters";

import type { CharacterFactsScope } from "./character-keys";

export async function readFreshCharacterFact({
  bookId,
  characterId,
  factId,
  pageNumber = 1,
}: CharacterFactsScope & {
  factId: string;
  pageNumber?: number;
}): Promise<Nullable<CharacterFactView>> {
  const { items, pagesCount } = PaginatedCharacterFactsSchema.parse(
    await characterFactsControllerList(bookId, characterId, {
      pageNumber,
      pageSize: CHARACTER_FACTS_PAGE_SIZE,
    }),
  );
  const found = items.find(({ id }) => id === factId);
  if (found !== undefined) return found;
  if (pageNumber >= pagesCount) return null;
  return readFreshCharacterFact({ bookId, characterId, factId, pageNumber: pageNumber + 1 });
}
