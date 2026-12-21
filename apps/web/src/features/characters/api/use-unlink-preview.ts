import type { BookCharacterUnlinkPreview } from "@app/shared";

import { BookCharacterUnlinkPreviewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { bookCharactersControllerUnlinkPreview } from "@/shared/api/generated/endpoints/characters/characters";

import type { CharacterFactsScope } from "./character-keys";

import { characterKeys } from "./character-keys";

export function useUnlinkPreview({
  bookId,
  characterId,
  enabled,
  freshUntilInvalidated,
}: CharacterFactsScope & { enabled: boolean; freshUntilInvalidated: boolean }) {
  return useQuery({
    enabled,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<BookCharacterUnlinkPreview> =>
      BookCharacterUnlinkPreviewSchema.parse(
        await bookCharactersControllerUnlinkPreview(bookId, characterId, { signal }),
      ),
    queryKey: characterKeys.unlinkPreview({ bookId, characterId }),
    refetchOnMount: "always",
    staleTime: freshUntilInvalidated ? Number.POSITIVE_INFINITY : 0,
  });
}
