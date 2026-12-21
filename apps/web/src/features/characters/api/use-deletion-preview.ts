import type { CharacterDeletionPreview } from "@app/shared";

import { CharacterDeletionPreviewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { charactersControllerDeletionPreview } from "@/shared/api/generated/endpoints/characters/characters";

import { characterKeys } from "./character-keys";

export function useDeletionPreview({
  characterId,
  enabled,
}: {
  characterId: string;
  enabled: boolean;
}) {
  return useQuery({
    enabled,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<CharacterDeletionPreview> =>
      CharacterDeletionPreviewSchema.parse(
        await charactersControllerDeletionPreview(characterId, { signal }),
      ),
    queryKey: characterKeys.deletionPreview(characterId),
    refetchOnMount: "always",
    staleTime: 0,
  });
}
