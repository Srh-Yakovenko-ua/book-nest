"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

const COUNTDOWN = {
  pausingAttributes: ["data-expanded", "data-front", "data-swiping", "data-visible"],
  tickMs: 250,
  toastSelector: "[data-sonner-toast]",
} as const;

type Countdown = {
  focused: boolean;
  intervalId?: ReturnType<typeof setInterval>;
  remainingMs: number;
};

type RecoveryToastActionProps = {
  accessibleLabel: string;
  durationMs: number;
  label: string;
  onActivate: () => void;
  onExpire: () => void;
};

export function RecoveryToastAction({
  accessibleLabel,
  durationMs,
  label,
  onActivate,
  onExpire,
}: RecoveryToastActionProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [activated, setActivated] = useState(false);

  useEffect(() => {
    const toastElement = buttonRef.current?.closest<HTMLElement>(COUNTDOWN.toastSelector);
    if (!toastElement) return;
    return startVisibleCountdown({ durationMs, onExpire, toastElement });
  }, [durationMs, onExpire]);

  function activate() {
    if (activated) return;
    setActivated(true);
    const toastElement = buttonRef.current?.closest<HTMLElement>(COUNTDOWN.toastSelector);
    if (toastElement && document.activeElement === buttonRef.current) {
      toastElement.focus({ preventScroll: true });
    }
    onActivate();
  }

  return (
    <Button
      aria-label={accessibleLabel}
      className="ms-auto h-auto min-h-11 shrink-0 px-3 whitespace-normal"
      disabled={activated}
      onClick={activate}
      ref={buttonRef}
      variant="outline"
    >
      {label}
    </Button>
  );
}

function startVisibleCountdown({
  durationMs,
  onExpire,
  toastElement,
}: {
  durationMs: number;
  onExpire: () => void;
  toastElement: HTMLElement;
}): () => void {
  const countdown: Countdown = { focused: false, remainingMs: durationMs };

  function isShownAndIdle(): boolean {
    const { expanded, front, swiping, visible } = toastElement.dataset;
    if (visible !== "true" || front !== "true") return false;
    if (expanded === "true" || swiping === "true") return false;
    return !countdown.focused && !document.hidden;
  }

  function stop() {
    clearInterval(countdown.intervalId);
    countdown.intervalId = undefined;
  }

  function tick() {
    countdown.remainingMs -= COUNTDOWN.tickMs;
    if (countdown.remainingMs > 0) return;
    stop();
    onExpire();
  }

  function sync() {
    if (!isShownAndIdle()) {
      stop();
      return;
    }
    countdown.intervalId ??= setInterval(tick, COUNTDOWN.tickMs);
  }

  function trackFocusIn() {
    countdown.focused = true;
    sync();
  }

  function trackFocusOut(event: FocusEvent) {
    const next = event.relatedTarget;
    countdown.focused = next instanceof Node && toastElement.contains(next);
    sync();
  }

  const observer = new MutationObserver(sync);
  observer.observe(toastElement, { attributeFilter: [...COUNTDOWN.pausingAttributes] });
  toastElement.addEventListener("focusin", trackFocusIn);
  toastElement.addEventListener("focusout", trackFocusOut);
  document.addEventListener("visibilitychange", sync);
  sync();

  return () => {
    stop();
    observer.disconnect();
    toastElement.removeEventListener("focusin", trackFocusIn);
    toastElement.removeEventListener("focusout", trackFocusOut);
    document.removeEventListener("visibilitychange", sync);
  };
}
