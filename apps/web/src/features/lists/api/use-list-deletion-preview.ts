import type { ListDeletionPreview } from "@app/shared";

import { ListDeletionPreviewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { listsControllerDeletionPreview } from "@/shared/api/generated/endpoints/lists/lists";

import { listKeys } from "./list-keys";

export function useListDeletionPreview(listId: string) {
  return useQuery({
    queryFn: async (): Promise<ListDeletionPreview> =>
      ListDeletionPreviewSchema.parse(await listsControllerDeletionPreview(listId)),
    queryKey: listKeys.deletionPreview(listId),
    refetchOnMount: "always",
    staleTime: 0,
  });
}
