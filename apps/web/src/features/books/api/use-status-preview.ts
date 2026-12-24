import type { BulkStatusPreviewInput, Nullable } from "@app/shared";

import { BulkStatusPreviewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { canonicalIdSet } from "@/lib/query-keys";
import { bulkBooksControllerStatusPreview } from "@/shared/api/generated/endpoints/books/books";

import { bookKeys } from "./book-keys";

export type StatusPreviewQuery = ReturnType<typeof useStatusPreview>;

export function useStatusPreview({
  input,
  isPaused,
}: {
  input: Nullable<BulkStatusPreviewInput>;
  isPaused: boolean;
}) {
  return useQuery({
    enabled: input !== null && !isPaused,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      if (input === null) throw new Error("A status preview needs a target");
      return BulkStatusPreviewSchema.parse(
        await bulkBooksControllerStatusPreview(
          { ...input, bookIds: canonicalIdSet(input.bookIds) },
          { signal },
        ),
      );
    },
    queryKey: bookKeys.statusPreview(input),
    refetchOnMount: "always",
    staleTime: 0,
  });
}
