import { useMutation, useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { listsControllerDelete } from "@/shared/api/generated/endpoints/lists/lists";

export function useDeleteList(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => listsControllerDelete(id),
    onSuccess: () => {
      void bookChangeEffects.listRemoved(queryClient, id);
    },
  });
}
