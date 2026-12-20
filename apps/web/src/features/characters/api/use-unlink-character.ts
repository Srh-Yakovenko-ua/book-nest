import { BookCharacterUnlinkImpactChangedDetailsSchema, CHARACTER_ERROR_CODES } from "@app/shared";
import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";
import { captureFeedbackSession, isFeedbackSessionCurrent } from "@/lib/recovery-feedback";
import { bookCharactersControllerUnlink } from "@/shared/api/generated/endpoints/characters/characters";

import type { CharacterFactsScope } from "./character-keys";

import { characterChangeEffects } from "./character-change-effects";
import { characterKeys } from "./character-keys";

type UnlinkCharacterInput = CharacterFactsScope & {
  expectedImpact: string;
};

export function useUnlinkCharacter() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      bookId,
      characterId,
      expectedImpact,
    }: UnlinkCharacterInput): Promise<void> => {
      await bookCharactersControllerUnlink(bookId, characterId, { expectedImpact });
    },
    onError: (error, { bookId, characterId }, session) => {
      const failure = classifyMutationError(error);
      if (failure.kind === "unknown") {
        void refreshAfterUnlink(queryClient, { bookId, characterId });
        return;
      }
      if (failure.error.code !== CHARACTER_ERROR_CODES.impactChanged) return;
      if (session === undefined || !isFeedbackSessionCurrent(session)) return;
      const queryKey = characterKeys.unlinkPreview({ bookId, characterId });
      const details = BookCharacterUnlinkImpactChangedDetailsSchema.safeParse(
        failure.error.details,
      );
      if (details.success) {
        queryClient.setQueryData(queryKey, details.data.preview);
        return;
      }
      void queryClient.invalidateQueries({ queryKey });
    },
    onMutate: () => captureFeedbackSession(),
    onSuccess: (_result, { bookId, characterId }) =>
      refreshAfterUnlink(queryClient, { bookId, characterId }),
  });
}

async function refreshAfterUnlink(
  queryClient: QueryClient,
  { bookId, characterId }: CharacterFactsScope,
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
