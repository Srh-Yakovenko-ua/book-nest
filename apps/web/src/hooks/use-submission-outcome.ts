"use client";

import type { Nullable } from "@app/shared";

import { hashKey, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import type { UnknownOutcomeState } from "@/components/unknown-outcome-notice";
import type { FeedbackSession } from "@/lib/recovery-feedback";

import { classifyMutationError } from "@/lib/api-errors";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import { useMountedRef } from "./use-mounted-ref";

type Submission<Result> = {
  onRejected: (settled: { error: unknown; isMounted: boolean }) => void;
  onSaved: (settled: { hasLaterInput: boolean; isMounted: boolean; result?: Result }) => void;
  readInput?: () => unknown;
  verify: Nullable<() => Promise<boolean>>;
  write: () => Promise<Result>;
};

type SubmissionReading = "different" | "saved" | "unreadable";

type SubmissionRun<Result> = {
  sentInput: string;
  session: FeedbackSession;
  submission: Submission<Result>;
};

export function useSubmissionOutcome() {
  const tOutcome = useTranslations("common.outcome");
  const mountedRef = useMountedRef();
  const queryClient = useQueryClient();
  const isRunningRef = useRef(false);
  const [isBusy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Nullable<UnknownOutcomeState>>(null);

  function beginRun(): boolean {
    if (isRunningRef.current) return false;
    isRunningRef.current = true;
    setBusy(true);
    return true;
  }

  function endRun() {
    isRunningRef.current = false;
    if (mountedRef.current) setBusy(false);
  }

  async function check<Result>({
    sentInput,
    session,
    submission,
  }: SubmissionRun<Result>): Promise<void> {
    if (submission.verify !== null && mountedRef.current) setNotice({ kind: "checking" });
    const reading = await readSubmission(submission);
    endRun();
    if (!isFeedbackSessionCurrent(session)) return;

    if (reading === "saved") {
      void queryClient.invalidateQueries();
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
    const recheck = () => {
      if (!beginRun()) return;
      void check({ sentInput, session: captureFeedbackSession(), submission });
    };
    setNotice({
      hasCheckFailed: reading === "unreadable",
      kind: "unresolved",
      onCheck: submission.verify === null ? null : recheck,
    });
  }

  async function submit<Result>(submission: Submission<Result>): Promise<void> {
    if (!beginRun()) return;
    const sentInput = inputHash(submission);
    const session = captureFeedbackSession();
    setNotice(null);
    let result: Result;
    try {
      result = await submission.write();
    } catch (error) {
      if (!isFeedbackSessionCurrent(session)) {
        endRun();
        return;
      }
      if (classifyMutationError(error).kind === "rejected") {
        endRun();
        submission.onRejected({ error, isMounted: mountedRef.current });
        return;
      }
      await check({ sentInput, session, submission });
      return;
    }
    endRun();
    if (!isFeedbackSessionCurrent(session)) return;
    submission.onSaved({
      hasLaterInput: inputHash(submission) !== sentInput,
      isMounted: mountedRef.current,
      result,
    });
  }

  return {
    isBusy,
    isChecking: notice?.kind === "checking",
    isUnresolved: notice?.kind === "unresolved",
    notice,
    submit,
  };
}

function inputHash<Result>({ readInput }: Submission<Result>): string {
  return hashKey([readInput?.()]);
}

async function readSubmission<Result>({ verify }: Submission<Result>): Promise<SubmissionReading> {
  if (verify === null) return "different";
  try {
    return (await verify()) ? "saved" : "different";
  } catch {
    return "unreadable";
  }
}
