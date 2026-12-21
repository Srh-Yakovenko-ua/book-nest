"use client";

import { useQueryClient } from "@tanstack/react-query";

import { bookChangeEffects } from "@/features/books/api/book-change-effects";
import { matchesAnyKeyPrefix } from "@/lib/query-keys";

import { listKeys } from "./list-keys";

export type ListCacheInvalidation = {
  booksChanged: () => void;
  favoriteChanged: () => void;
  listDuplicated: () => void;
  listEdited: () => void;
  positionChanged: () => void;
};

export function useListCacheInvalidation(listId: string): ListCacheInvalidation {
  const queryClient = useQueryClient();

  return {
    booksChanged: () => {
      void bookChangeEffects.booksChanged(queryClient, { changes: ["listed"] });
    },
    favoriteChanged: () => {
      void bookChangeEffects.booksChanged(queryClient, { changes: ["favorited"] });
    },
    listDuplicated: () => {
      void bookChangeEffects.booksChanged(queryClient, { changes: ["listDuplicated"] });
    },
    listEdited: () => {
      void bookChangeEffects.booksChanged(queryClient, {
        changes: ["listEdited"],
        keep: [matchesAnyKeyPrefix(listKeys.facets(listId), listKeys.overview(listId))],
      });
    },
    positionChanged: () => {
      void queryClient.invalidateQueries({ queryKey: listKeys.detail(listId) });
    },
  };
}
