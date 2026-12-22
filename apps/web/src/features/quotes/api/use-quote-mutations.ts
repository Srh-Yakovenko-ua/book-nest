import type {
  CreateQuoteInput,
  QuoteCreateIntentStatus,
  QuoteDeletionResult,
  QuoteView,
  UpdateQuoteInput,
} from "@app/shared";

import {
  QuoteCreateIntentStatusSchema,
  QuoteDeletionResultSchema,
  QuoteViewSchema,
} from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";
import { matchesApiRoot } from "@/lib/query-keys";
import {
  bookQuotesControllerCreateQuote,
  bookQuotesControllerDeleteQuote,
  bookQuotesControllerGetQuoteCreateIntent,
  bookQuotesControllerRestoreQuote,
  bookQuotesControllerUpdateQuote,
} from "@/shared/api/generated/endpoints/quotes/quotes";

import { quoteChangeEffects } from "./quote-change-effects";
import { QUOTE_WRITES } from "./quote-keys";

type CheckQuoteIntentVariables = {
  bookId: string;
  intentId: string;
};

type CreateQuoteVariables = {
  bookId: string;
  input: CreateQuoteInput;
};

type DeleteQuoteVariables = {
  bookId: string;
  quoteId: string;
};

type RestoreQuoteVariables = {
  bookId: string;
  receipt: QuoteDeletionResult;
};

type UpdateQuoteVariables = {
  bookId: string;
  input: UpdateQuoteInput;
  quoteId: string;
};

export function useCheckQuoteIntent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      bookId,
      intentId,
    }: CheckQuoteIntentVariables): Promise<QuoteCreateIntentStatus> =>
      QuoteCreateIntentStatusSchema.parse(
        await bookQuotesControllerGetQuoteCreateIntent(bookId, intentId),
      ),
    onSettled: (_status, _error, { bookId }) => {
      void quoteChangeEffects.quotesChanged(queryClient, { bookId, change: "created" });
    },
  });
}

export function useCreateQuote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ bookId, input }: CreateQuoteVariables): Promise<QuoteView> =>
      QuoteViewSchema.parse(await bookQuotesControllerCreateQuote(bookId, input)),
    mutationKey: QUOTE_WRITES,
    onSuccess: (_quote, { bookId }) => {
      void quoteChangeEffects.quotesChanged(queryClient, { bookId, change: "created" });
    },
  });
}

export function useDeleteQuote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ bookId, quoteId }: DeleteQuoteVariables): Promise<QuoteDeletionResult> =>
      QuoteDeletionResultSchema.parse(await bookQuotesControllerDeleteQuote(bookId, quoteId)),
    mutationKey: QUOTE_WRITES,
    onError: (error, { bookId }) => {
      if (classifyMutationError(error).kind === "rejected") return;
      void quoteChangeEffects.quotesChanged(queryClient, { bookId, change: "deleted" });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
    onSuccess: (_result, { bookId }) => {
      void quoteChangeEffects.quotesChanged(queryClient, { bookId, change: "deleted" });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
  });
}

export function useRestoreQuote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bookId, receipt }: RestoreQuoteVariables) =>
      bookQuotesControllerRestoreQuote(bookId, receipt.quoteId, {
        expectedDeletedAt: receipt.deletedAt,
      }),
    onSettled: (_result, _error, { bookId }) => {
      void quoteChangeEffects.quotesChanged(queryClient, { bookId, change: "created" });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
  });
}

export function useUpdateQuote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ bookId, input, quoteId }: UpdateQuoteVariables): Promise<QuoteView> =>
      QuoteViewSchema.parse(await bookQuotesControllerUpdateQuote(bookId, quoteId, input)),
    mutationKey: QUOTE_WRITES,
    onError: (error, { bookId }) => {
      if (classifyMutationError(error).kind === "rejected") return;
      void quoteChangeEffects.quotesChanged(queryClient, { bookId, change: "updated" });
    },
    onSuccess: (_quote, { bookId }) => {
      void quoteChangeEffects.quotesChanged(queryClient, { bookId, change: "updated" });
    },
  });
}
