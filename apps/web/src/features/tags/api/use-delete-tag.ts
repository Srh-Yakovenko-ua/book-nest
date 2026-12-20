import { TAG_ERROR_CODES, TagImpactChangedDetailsSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";
import { tagsControllerDelete } from "@/shared/api/generated/endpoints/tags/tags";

import { tagChangeEffects } from "./tag-change-effects";
import { tagsKeys } from "./tags-keys";

type DeleteTagInput = {
  expectedImpact: string;
  tagId: string;
};

export function useDeleteTag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ expectedImpact, tagId }: DeleteTagInput) =>
      tagsControllerDelete(tagId, { expectedImpact }),
    onError: (error, { tagId }) => {
      if (classifyMutationError(error).kind === "unknown") {
        void tagChangeEffects.tagsChanged(queryClient, { change: "deleted" });
        return;
      }
      if (!(error instanceof ApiError) || error.code !== TAG_ERROR_CODES.impactChanged) return;
      const queryKey = tagsKeys.deletionPreview(tagId);
      const details = TagImpactChangedDetailsSchema.safeParse(error.details);
      if (details.success) {
        queryClient.setQueryData(queryKey, details.data.preview);
        return;
      }
      void queryClient.invalidateQueries({ queryKey });
    },
    onSuccess: () => {
      void tagChangeEffects.tagsChanged(queryClient, { change: "deleted" });
    },
  });
}
