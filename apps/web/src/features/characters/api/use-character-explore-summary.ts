import type { CharacterExploreSummaryView } from "@app/shared";

import { CharacterExploreSummaryViewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { characterExploreSummaryControllerGetSummary } from "@/shared/api/generated/endpoints/characters/characters";

import { characterKeys } from "./character-keys";

export function useCharacterExploreSummary({ characterId }: { characterId: string }) {
  return useQuery({
    queryFn: async ({ signal }): Promise<CharacterExploreSummaryView> =>
      CharacterExploreSummaryViewSchema.parse(
        await characterExploreSummaryControllerGetSummary(characterId, { signal }),
      ),
    queryKey: characterKeys.exploreSummary(characterId),
  });
}
