import type { Nullable, ReadingLossField } from "@app/shared";

import { READING_STATUS_ERROR_CODES, ReadingLossFieldSchema } from "@app/shared";
import { z } from "zod";

import { HTTP_STATUS } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";

const UnconfirmedLossDetailsSchema = z.object({
  unconfirmedLosses: z.array(ReadingLossFieldSchema).min(1),
});

export function readingLossesToConfirm({
  alreadyConfirmed,
  unconfirmed,
}: {
  alreadyConfirmed: readonly ReadingLossField[];
  unconfirmed: readonly ReadingLossField[];
}): ReadingLossField[] {
  return ReadingLossFieldSchema.options.filter(
    (field) => alreadyConfirmed.includes(field) || unconfirmed.includes(field),
  );
}

export function unconfirmedReadingLosses(error: unknown): Nullable<ReadingLossField[]> {
  if (!(error instanceof ApiError) || error.status !== HTTP_STATUS.conflict) return null;
  if (error.code !== READING_STATUS_ERROR_CODES.UNCONFIRMED_LOSS) return null;
  const details = UnconfirmedLossDetailsSchema.safeParse(error.details);
  return details.success ? details.data.unconfirmedLosses : null;
}
