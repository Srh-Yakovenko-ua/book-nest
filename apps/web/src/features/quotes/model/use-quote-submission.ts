"use client";

import type { Nullable, QuoteCreateIntentStatus, QuoteView } from "@app/shared";

import { QUOTE_CREATE_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";

import type { FeedbackSession } from "@/lib/recovery-feedback";

import { useMountedRef } from "@/hooks/use-mounted-ref";
import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  linkSavedToast,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import type { useCreateQuote } from "../api/use-quote-mutations";
import type { QuoteDraft, QuoteSubmission, QuoteSubmissionOutcome } from "./quote-submission";

import { useCheckQuoteIntent } from "../api/use-quote-mutations";
import {
  isSameQuoteDraft,
  quoteResubmission,
  startQuoteSubmission,
  submissionOnServerClock,
} from "./quote-submission";

type IntentReading = "unreadable" | QuoteCreateIntentStatus["status"];

type SettledOutcome = Exclude<QuoteSubmissionOutcome, { kind: "checking" }>;

type SubmissionAttempt = SubmissionRun & { kind: "corrected" | "first" | "replay" };

type SubmissionRun = {
  session: FeedbackSession;
  submission: QuoteSubmission;
};

export function useQuoteSubmission({
  createQuote,
  onCreated,
  onRejected,
  readDraft,
}: {
  createQuote: ReturnType<typeof useCreateQuote>;
  onCreated: () => void;
  onRejected: (error: unknown) => void;
  readDraft: () => Nullable<QuoteDraft>;
}) {
  const t = useTranslations("quotes.dialog");
  const tOutcome = useTranslations("common.outcome");
  const checkQuoteIntent = useCheckQuoteIntent();
  const mountedRef = useMountedRef();
  const [outcome, setOutcome] = useState<Nullable<QuoteSubmissionOutcome>>(null);
  const isSubmittingRef = useRef(false);

  function finishCreated({ created, session }: { created?: QuoteView; session: FeedbackSession }) {
    if (!isFeedbackSessionCurrent(session)) return;
    linkSavedToast({ toastId: toast.success(t("addSuccess")), write: created });
    if (mountedRef.current) onCreated();
  }

  function finishFound({ session, submission }: SubmissionRun) {
    const draft = readDraft();
    if (!mountedRef.current || draft === null || isSameQuoteDraft(submission, draft)) {
      finishCreated({ session });
      return;
    }
    if (!isFeedbackSessionCurrent(session)) return;
    setOutcome(null);
    toast.success(t("addSuccess"));
  }

  function finishRejected({ error, session }: { error: unknown; session: FeedbackSession }) {
    if (!isFeedbackSessionCurrent(session)) return;
    if (mountedRef.current) {
      onRejected(error);
      return;
    }
    toast.error(t("errors.generic"));
  }

  function finishUnconfirmed(session: FeedbackSession, settled: SettledOutcome) {
    if (mountedRef.current) {
      setOutcome(settled);
      return;
    }
    showUnknownOutcome({
      description: tOutcome(settled.kind),
      session,
      title: tOutcome("unknownTitle"),
    });
  }

  async function readStatus({ bookId, intent }: QuoteSubmission): Promise<IntentReading> {
    try {
      const { status } = await checkQuoteIntent.mutateAsync({ bookId, intentId: intent.id });
      return status;
    } catch {
      return "unreadable";
    }
  }

  async function check({ session, submission }: SubmissionRun) {
    if (mountedRef.current) setOutcome({ kind: "checking", submission });
    const reading = await readStatus(submission);
    switch (reading) {
      case "committed":
        finishFound({ session, submission });
        return;
      case "expired":
        finishUnconfirmed(session, unresolved({ replay: "blocked", submission }));
        return;
      case "unavailable":
        finishUnconfirmed(session, { kind: "unavailable", submission });
        return;
      case "unknown":
        finishUnconfirmed(session, unresolved({ replay: "safe", submission }));
        return;
      case "unreadable":
        finishUnconfirmed(session, {
          ...unresolved({ replay: "blocked", submission }),
          hasCheckFailed: true,
        });
        return;
      default:
        assertNever(reading);
    }
  }

  async function settleFailure({
    error,
    isReplay,
    ...run
  }: SubmissionRun & { error: unknown; isReplay: boolean }) {
    const failure = classifyMutationError(error);
    if (failure.kind === "unknown") {
      if (isFeedbackSessionCurrent(run.session)) await check(run);
      return;
    }
    const { submission } = run;
    switch (failure.error.code) {
      case QUOTE_CREATE_ERROR_CODES.intentExpired:
      case QUOTE_CREATE_ERROR_CODES.intentMismatch:
        if (isReplay) {
          finishUnconfirmed(run.session, unresolved({ replay: "blocked", submission }));
          return;
        }
        finishRejected({ error, session: run.session });
        return;
      case QUOTE_CREATE_ERROR_CODES.intentUnavailable:
        finishUnconfirmed(run.session, { kind: "unavailable", submission });
        return;
      default:
        finishRejected({ error, session: run.session });
    }
  }

  async function submit(draft: QuoteDraft) {
    const resubmission = quoteResubmission({ draft, outcome });
    if (isSubmittingRef.current || createQuote.isPending || resubmission === "blocked") return;
    isSubmittingRef.current = true;
    const isReplay = resubmission === "replay" && outcome !== null;
    const session = captureFeedbackSession();
    setOutcome(null);
    await send(
      isReplay
        ? { kind: "replay", session, submission: outcome.submission }
        : { kind: "first", session, submission: startQuoteSubmission(draft) },
    );
    isSubmittingRef.current = false;
  }

  async function send({ kind, ...run }: SubmissionAttempt): Promise<void> {
    const { bookId, input, intent } = run.submission;
    let created: QuoteView;
    try {
      created = await createQuote.mutateAsync({
        bookId,
        input: { ...input, createIntent: intent },
      });
    } catch (error) {
      const corrected =
        kind === "first" ? submissionOnServerClock({ error, submission: run.submission }) : null;
      if (corrected !== null && isFeedbackSessionCurrent(run.session)) {
        await send({ ...run, kind: "corrected", submission: corrected });
        return;
      }
      await settleFailure({ ...run, error, isReplay: kind === "replay" });
      return;
    }
    finishCreated({ created, session: run.session });
  }

  function recheck() {
    if (outcome === null || checkQuoteIntent.isPending) return;
    void check({ session: captureFeedbackSession(), submission: outcome.submission });
  }

  return { outcome, recheck, submit };
}

function unresolved({
  replay,
  submission,
}: Pick<Extract<QuoteSubmissionOutcome, { kind: "unresolved" }>, "replay" | "submission">) {
  return { hasCheckFailed: false, kind: "unresolved", replay, submission } as const;
}
