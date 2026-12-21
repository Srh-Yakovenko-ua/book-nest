import type { Mutation, QueryClient } from "@tanstack/react-query";

import { readingQueueKeys } from "./reading-queue-keys";

const QUEUE_WRITES = [...readingQueueKeys.queue(), "write"] as const;

export const queueWriteKeys = {
  all: QUEUE_WRITES,
  reorder: [...QUEUE_WRITES, "reorder"] as const,
};

export function pendingQueueWrites(queryClient: QueryClient): Mutation[] {
  return queryClient
    .getMutationCache()
    .findAll({ mutationKey: queueWriteKeys.all, status: "pending" });
}
