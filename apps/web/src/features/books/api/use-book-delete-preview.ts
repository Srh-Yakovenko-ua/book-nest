import { BookDeletePreviewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { canonicalIdSet } from "@/lib/query-keys";
import { bulkBooksControllerDeletePreview } from "@/shared/api/generated/endpoints/books/books";

import { bookKeys } from "./book-keys";

export function useBookDeletePreview({
  bookIds,
  enabled,
}: {
  bookIds: readonly string[];
  enabled: boolean;
}) {
  return useQuery({
    enabled,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      BookDeletePreviewSchema.parse(
        await bulkBooksControllerDeletePreview({ bookIds: canonicalIdSet(bookIds) }, { signal }),
      ),
    queryKey: bookKeys.deletePreview(bookIds),
    refetchOnMount: "always",
    staleTime: 0,
  });
}
