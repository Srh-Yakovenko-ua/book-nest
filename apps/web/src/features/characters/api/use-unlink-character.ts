import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";
import { bookCharactersControllerUnlink } from "@/shared/api/generated/endpoints/characters/characters";

import { characterChangeEffects } from "./character-change-effects";
import { characterKeys } from "./character-keys";

type UnlinkCharacterVariables = {
  bookId: string;
  characterId: string;
};

export function useUnlinkCharacter() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ bookId, characterId }: UnlinkCharacterVariables): Promise<void> => {
      await bookCharactersControllerUnlink(bookId, characterId);
    },
    onError: (error, variables) => {
      if (classifyMutationError(error).kind !== "unknown") return;
      void refreshAfterUnlink(queryClient, variables);
    },
    onSuccess: (_result, variables) => refreshAfterUnlink(queryClient, variables),
  });
}

async function refreshAfterUnlink(
  queryClient: QueryClient,
  { bookId, characterId }: UnlinkCharacterVariables,
): Promise<void> {
  void characterChangeEffects.charactersChanged(queryClient, {
    bookId,
    change: "unlinkedFromBook",
  });
  await queryClient.invalidateQueries(
    { queryKey: characterKeys.detailsScope(characterId) },
    { cancelRefetch: false },
  );
}
