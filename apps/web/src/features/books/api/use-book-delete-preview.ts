import { BookDeletePreviewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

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
    queryFn: async () =>
      BookDeletePreviewSchema.parse(
        await bulkBooksControllerDeletePreview({ bookIds: [...bookIds] }),
      ),
    queryKey: bookKeys.deletePreview(bookIds),
    refetchOnMount: "always",
    staleTime: 0,
  });
}
