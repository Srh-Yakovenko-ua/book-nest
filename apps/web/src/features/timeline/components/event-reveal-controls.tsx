"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { SpoilerGate } from "@/components/spoiler-gate";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { EventGuardReason } from "../model/event-guard";

import { GUARD_REASON_LABEL_KEYS } from "../model/event-guard";

export type EventRevealHandlers = {
  focusToggled: (eventId: string, element: Nullable<HTMLButtonElement>) => void;
  hide: (eventId: string) => void;
  reveal: (eventId: string) => void;
};

type EventHideButtonProps = {
  buttonRef?: Ref<HTMLButtonElement>;
  className?: string;
  onHide: () => void;
};

type GuardedEventGateProps = {
  actions?: ReactNode;
  onReveal: () => void;
  reason: EventGuardReason;
  revealRef?: Ref<HTMLButtonElement>;
};

export function EventHideButton({ buttonRef, className, onHide }: EventHideButtonProps) {
  const t = useTranslations("timeline.guarded");

  return (
    <Button
      className={cn("h-11 sm:h-8", className)}
      onClick={onHide}
      ref={buttonRef}
      size="sm"
      type="button"
      variant="ghost"
    >
      <UiIcon name="eye-off" size={14} />
      {t("hide")}
    </Button>
  );
}

export function GuardedEventGate({ actions, onReveal, reason, revealRef }: GuardedEventGateProps) {
  const t = useTranslations();

  return (
    <div className="relative">
      <SpoilerGate
        className={actions === undefined ? undefined : "pr-14"}
        reveal={{ label: t("timeline.guarded.reveal"), onReveal, ref: revealRef }}
        title={t(GUARD_REASON_LABEL_KEYS[reason])}
        variant="compact"
      />
      {actions === undefined ? null : <div className="absolute top-3 right-3">{actions}</div>}
    </div>
  );
}
