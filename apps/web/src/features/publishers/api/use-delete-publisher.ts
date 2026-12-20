import { PUBLISHER_ERROR_CODES } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError, isApiErrorCode } from "@/lib/api-errors";
import { publishersControllerDeleteCustom } from "@/shared/api/generated/endpoints/publishers/publishers";

import { publisherChangeEffects } from "./publisher-change-effects";
import { publisherKeys } from "./publisher-keys";

export function useDeletePublisher(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => publishersControllerDeleteCustom(id),
    onError: (error) => {
      if (isApiErrorCode(error, PUBLISHER_ERROR_CODES.hasBooks)) {
        void queryClient.invalidateQueries({ queryKey: publisherKeys.detail(id) });
        return;
      }
      if (classifyMutationError(error).kind === "rejected") return;
      void queryClient.invalidateQueries({ queryKey: publisherKeys.detail(id) });
      void publisherChangeEffects.publishersChanged(queryClient, { change: "deleted" });
    },
    onSuccess: () => {
      void publisherChangeEffects.publisherRemoved(queryClient, {
        change: "deleted",
        publisherId: id,
      });
    },
  });
}
