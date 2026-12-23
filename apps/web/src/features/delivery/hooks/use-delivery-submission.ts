"use client";

import type { Nullable } from "@app/shared";

import { useState } from "react";
import { toast } from "sonner";

import { useDeliveryErrorText } from "@/features/books/hooks/use-delivery-error-text";
import { isRepeatUnsafe } from "@/features/books/model/submission-repeat";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";

import { useDeliverySync } from "../api/delivery-cache";

export type DeliverySubmission = ReturnType<typeof useDeliverySubmission>;

type DeliverySave<Result> = {
  announce: (saved: { isMounted: boolean; result?: Result }) => void;
  explain?: (error: unknown) => Nullable<string>;
  onLaterInput?: () => void;
  readInput?: () => unknown;
  verify: Nullable<() => Promise<boolean>>;
  write: () => Promise<Result>;
};

export function useDeliverySubmission({ onDone }: { onDone: () => void }) {
  const deliveryErrorText = useDeliveryErrorText();
  const sync = useDeliverySync();
  const outcome = useSubmissionOutcome();
  const [formError, setFormError] = useState<Nullable<string>>(null);
  const [hasUnsavedLaterInput, setHasUnsavedLaterInput] = useState(false);

  function save<Result>({
    announce,
    explain = deliveryErrorText,
    onLaterInput,
    readInput,
    verify,
    write,
  }: DeliverySave<Result>) {
    setFormError(null);
    setHasUnsavedLaterInput(false);
    void outcome.submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setFormError(explain(error));
        else toast.error(deliveryErrorText(error));
      },
      onSaved: ({ hasLaterInput, isMounted, result }) => {
        if (result === undefined) sync();
        if (isMounted && hasLaterInput) {
          onLaterInput?.();
          setHasUnsavedLaterInput(true);
          return;
        }
        announce({ isMounted, result });
        if (isMounted) onDone();
      },
      readInput,
      verify,
      write,
    });
  }

  return {
    formError,
    hasUnsavedLaterInput,
    isBusy: outcome.isBusy,
    isRepeatUnsafe: isRepeatUnsafe(outcome.notice),
    isUnresolved: outcome.isUnresolved,
    notice: outcome.notice,
    save,
    setFormError,
  };
}
