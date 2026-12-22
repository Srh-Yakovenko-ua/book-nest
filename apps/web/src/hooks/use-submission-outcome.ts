"use client";

import type { Nullable } from "@app/shared";

import { hashKey } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";

import type { UnknownOutcomeState } from "@/components/unknown-outcome-notice";
import type { FeedbackSession } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import { useMountedRef } from "./use-mounted-ref";

type Submission = {
  onRejected: (settled: { error: unknown; isMounted: boolean }) => void;
  onSaved: (settled: { hasLaterInput: boolean; isMounted: boolean; result?: unknown }) => void;
  readInput?: () => unknown;
  verify: Nullable<() => Promise<boolean>>;
  write: () => Promise<unknown>;
};

type SubmissionReading = "different" | "saved" | "unreadable";

type SubmissionRun = { sentInput: string; session: FeedbackSession; submission: Submission };

export function useSubmissionOutcome() {
  const tOutcome = useTranslations("common.outcome");
  const mountedRef = useMountedRef();
  const [notice, setNotice] = useState<Nullable<UnknownOutcomeState>>(null);

  async function check({ sentInput, session, submission }: SubmissionRun): Promise<void> {
    if (submission.verify !== null && mountedRef.current) setNotice({ kind: "checking" });
    const reading = await readSubmission(submission);
    if (!isFeedbackSessionCurrent(session)) return;

    if (reading === "saved") {
      if (mountedRef.current) setNotice(null);
      submission.onSaved({
        hasLaterInput: inputHash(submission) !== sentInput,
        isMounted: mountedRef.current,
      });
      return;
    }
    if (!mountedRef.current) {
      showUnknownOutcome({
        description: tOutcome("unresolved"),
        session,
        title: tOutcome("unknownTitle"),
      });
      return;
    }
    const recheck = () => void check({ sentInput, session: captureFeedbackSession(), submission });
    setNotice({
      hasCheckFailed: reading === "unreadable",
      kind: "unresolved",
      onCheck: submission.verify === null ? null : recheck,
    });
  }

  async function submit(submission: Submission): Promise<void> {
    const sentInput = inputHash(submission);
    const session = captureFeedbackSession();
    setNotice(null);
    let result: unknown;
    try {
      result = await submission.write();
    } catch (error) {
      if (!isFeedbackSessionCurrent(session)) return;
      if (classifyMutationError(error).kind === "rejected") {
        submission.onRejected({ error, isMounted: mountedRef.current });
        return;
      }
      await check({ sentInput, session, submission });
      return;
    }
    if (!isFeedbackSessionCurrent(session)) return;
    submission.onSaved({ hasLaterInput: false, isMounted: mountedRef.current, result });
  }

  return { isChecking: notice?.kind === "checking", notice, submit };
}

function inputHash({ readInput }: Submission): string {
  return hashKey([readInput?.()]);
}

async function readSubmission({ verify }: Submission): Promise<SubmissionReading> {
  if (verify === null) return "different";
  try {
    return (await verify()) ? "saved" : "different";
  } catch {
    return "unreadable";
  }
}
