import { useQuery } from "@tanstack/react-query";

import { listKeys } from "./list-keys";
import { readFreshList } from "./read-fresh-list";

export function useListForEdit(listId: string) {
  return useQuery({
    gcTime: 0,
    queryFn: () => readFreshList(listId),
    queryKey: listKeys.edit(listId),
    refetchOnMount: "always",
    staleTime: Infinity,
  });
}
