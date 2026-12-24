import type { Mutation, MutationFunctionContext, MutationMeta } from "@tanstack/react-query";

import { matchMutation } from "@tanstack/react-query";
import { z } from "zod";

import { DELIVERY_WRITES } from "@/features/delivery/api/delivery-keys";
import { listKeys } from "@/features/lists/api/list-keys";
import { HTTP_STATUS } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";

import { bookWriteKeys } from "./book-write-keys";
import { queueWriteKeys } from "./reading-queue-write-keys";

export const BULK_WRITE = { isBulkWrite: true } as const satisfies MutationMeta;

const WRITE_FAMILIES = [
  bookWriteKeys.all,
  bookWriteKeys.presence,
  DELIVERY_WRITES,
  listKeys.memberships,
  queueWriteKeys.all,
];

const WrittenEntrySchema = z.union([
  z.string().transform((id) => [id]),
  z
    .object({
      bookId: z.string().optional(),
      bookIds: z.array(z.string()).optional(),
      id: z.string().optional(),
      items: z.array(z.object({ bookId: z.string() })).optional(),
      relatedIds: z.array(z.string()).optional(),
      shipmentId: z.string().optional(),
      shipmentIds: z.array(z.string()).optional(),
    })
    .transform(
      ({ bookId, bookIds = [], id, items = [], relatedIds = [], shipmentId, shipmentIds = [] }) => [
        ...[bookId, id, shipmentId].filter((value) => value !== undefined),
        ...bookIds,
        ...items.map((item) => item.bookId),
        ...relatedIds,
        ...shipmentIds,
      ],
    ),
]);

const KeyIdSchema = z.uuid();

const WrittenIdsSchema = z.union([
  z.array(WrittenEntrySchema).transform((entries) => entries.flat()),
  WrittenEntrySchema,
]);

export function refuseConflictingWrite(
  variables: unknown,
  { client, meta, mutationKey }: MutationFunctionContext,
): void {
  const ids = new Set(writtenIds({ mutationKey, variables }));
  const isBulk = isBulkWrite(meta);
  const conflicts = client.getMutationCache().findAll({
    predicate: (other) =>
      other.state.variables !== variables &&
      (isBulk || isBulkWrite(other.meta)) &&
      isTrackedWrite(other) &&
      writtenIds({
        mutationKey: other.options.mutationKey,
        variables: other.state.variables,
      }).some((id) => ids.has(id)),
    status: "pending",
  });
  if (conflicts.length === 0) return;
  throw new ApiError(HTTP_STATUS.locked, "Another write of the same records is still running");
}

function isBulkWrite(meta: MutationMeta | undefined): boolean {
  return meta?.isBulkWrite === true;
}

function isTrackedWrite(mutation: Mutation): boolean {
  return WRITE_FAMILIES.some((mutationKey) => matchMutation({ mutationKey }, mutation));
}

function writtenIds({
  mutationKey = [],
  variables,
}: {
  mutationKey?: readonly unknown[];
  variables: unknown;
}): readonly string[] {
  const parsed = WrittenIdsSchema.safeParse(variables);
  const keyIds = mutationKey.flatMap((part) => KeyIdSchema.safeParse(part).data ?? []);
  return [...(parsed.success ? parsed.data : []), ...keyIds];
}
