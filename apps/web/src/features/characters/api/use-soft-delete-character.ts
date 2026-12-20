import type { CharacterDeletionResult } from "@app/shared";

import {
  CHARACTER_ERROR_CODES,
  CharacterDeletionResultSchema,
  CharacterImpactChangedDetailsSchema,
} from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { isApiErrorCode } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";
import { captureFeedbackSession, isFeedbackSessionCurrent } from "@/lib/recovery-feedback";
import { charactersControllerSoftDelete } from "@/shared/api/generated/endpoints/characters/characters";

import { characterChangeEffects } from "./character-change-effects";
import { characterKeys } from "./character-keys";

export type SoftDeleteCharacterInput = {
  characterId: string;
  expectedImpact: string;
};

export function useSoftDeleteCharacter() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      characterId,
      expectedImpact,
    }: SoftDeleteCharacterInput): Promise<CharacterDeletionResult> =>
      CharacterDeletionResultSchema.parse(
        await charactersControllerSoftDelete(characterId, { confirm: "true", expectedImpact }),
      ),
    onError: (error, { characterId }, session) => {
      if (isApiErrorCode(error, CHARACTER_ERROR_CODES.notFound)) {
        void characterChangeEffects.charactersChanged(queryClient, { change: "softDeleted" });
        return;
      }
      void characterChangeEffects.charactersChangedWhenOutcomeUnknown(queryClient, {
        error,
        input: { change: "softDeleted" },
      });
      if (!(error instanceof ApiError) || error.code !== CHARACTER_ERROR_CODES.impactChanged)
        return;
      if (session === undefined || !isFeedbackSessionCurrent(session)) return;
      const queryKey = characterKeys.deletionPreview(characterId);
      const details = CharacterImpactChangedDetailsSchema.safeParse(error.details);
      if (details.success) {
        queryClient.setQueryData(queryKey, details.data.preview);
        return;
      }
      void queryClient.invalidateQueries({ queryKey });
    },
    onMutate: () => captureFeedbackSession(),
    onSuccess: () => {
      void characterChangeEffects.charactersChanged(queryClient, { change: "softDeleted" });
    },
  });
}
