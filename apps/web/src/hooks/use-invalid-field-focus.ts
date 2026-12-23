"use client";

import type { RefObject } from "react";

import { useEffect, useRef } from "react";

import { focusFirstInvalidField } from "@/lib/invalid-field-focus";

type InvalidFieldFocusOptions<T extends HTMLElement> = {
  attempt: number;
  containerRef: RefObject<null | T>;
  isBusy: boolean;
};

export function useInvalidFieldFocus<T extends HTMLElement>({
  attempt,
  containerRef,
  isBusy,
}: InvalidFieldFocusOptions<T>) {
  const settledAttemptRef = useRef(attempt);
  const wasBusyRef = useRef(isBusy);

  useEffect(() => {
    if (isBusy) {
      wasBusyRef.current = true;
      return;
    }
    const isSettled = wasBusyRef.current || settledAttemptRef.current !== attempt;
    wasBusyRef.current = false;
    settledAttemptRef.current = attempt;
    if (isSettled) focusFirstInvalidField(containerRef.current);
  }, [attempt, containerRef, isBusy]);
}
