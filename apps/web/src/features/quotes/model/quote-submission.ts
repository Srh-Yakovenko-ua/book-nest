import type { CreateQuoteInput, Nullable, QuoteCreateIntent } from "@app/shared";

import {
  QUOTE_CREATE_ERROR_CODES,
  QUOTE_CREATE_INTENT_POLICY,
  QuoteCreateExpiredDetailsSchema,
} from "@app/shared";
import { hashKey } from "@tanstack/react-query";
import { add, isBefore, parseISO } from "date-fns";

import { ApiError } from "@/lib/http-client";

export type QuoteDraft = {
  bookId: string;
  input: Omit<CreateQuoteInput, "createIntent">;
};

export type QuoteSubmission = QuoteDraft & { intent: QuoteCreateIntent };

export type QuoteSubmissionOutcome =
  | {
      hasCheckFailed: boolean;
      kind: "unresolved";
      replay: QuoteReplay;
      submission: QuoteSubmission;
    }
  | { kind: "checking"; submission: QuoteSubmission }
  | { kind: "unavailable"; submission: QuoteSubmission };

type QuoteReplay = "blocked" | "safe";

type QuoteResubmission = "blocked" | "new" | "replay";

export function isSameQuoteDraft(left: QuoteDraft, right: QuoteDraft): boolean {
  return hashKey([left.bookId, left.input]) === hashKey([right.bookId, right.input]);
}

export function quoteResubmission({
  draft,
  outcome,
}: {
  draft: QuoteDraft;
  outcome: Nullable<QuoteSubmissionOutcome>;
}): QuoteResubmission {
  if (outcome === null) return "new";
  if (outcome.kind === "checking") return "blocked";
  if (!isSameQuoteDraft(outcome.submission, draft)) return "new";
  if (outcome.kind === "unavailable" || outcome.replay === "blocked") return "blocked";
  return isIntentOpen(outcome.submission.intent) ? "replay" : "blocked";
}

export function startQuoteSubmission({ bookId, input }: QuoteDraft): QuoteSubmission {
  return {
    bookId,
    input,
    intent: { id: crypto.randomUUID(), issuedAt: new Date().toISOString() },
  };
}

export function submissionOnServerClock({
  error,
  submission,
}: {
  error: unknown;
  submission: QuoteSubmission;
}): Nullable<QuoteSubmission> {
  if (!(error instanceof ApiError)) return null;
  if (error.code !== QUOTE_CREATE_ERROR_CODES.intentExpired) return null;
  const details = QuoteCreateExpiredDetailsSchema.safeParse(error.details);
  if (!details.success) return null;
  return {
    ...submission,
    intent: { id: crypto.randomUUID(), issuedAt: details.data.serverTime },
  };
}

function isIntentOpen({ issuedAt }: QuoteCreateIntent): boolean {
  return isBefore(new Date(), add(parseISO(issuedAt), QUOTE_CREATE_INTENT_POLICY.lifetime));
}
