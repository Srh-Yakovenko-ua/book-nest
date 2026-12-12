import type { Nullable } from "@app/shared";

import { HTTP_STATUS } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";

type CharacterEditRequest =
  { bookId: string; kind: "book" } | { kind: "global" } | { kind: "invalid-book" };

const UNAVAILABLE_CONTEXT_STATUSES: readonly number[] = [
  HTTP_STATUS.badRequest,
  HTTP_STATUS.forbidden,
  HTTP_STATUS.notFound,
];

export function isUnavailableContextError(error: unknown): boolean {
  return error instanceof ApiError && UNAVAILABLE_CONTEXT_STATUSES.includes(error.status);
}

export function resolveCharacterEditRequest(bookId: Nullable<string>): CharacterEditRequest {
  if (bookId === null) return { kind: "global" };
  return bookId.trim().length === 0 ? { kind: "invalid-book" } : { bookId, kind: "book" };
}
