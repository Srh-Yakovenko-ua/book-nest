"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { focusWhenNothingFocused } from "@/lib/focus-on-mount";

export type UnknownOutcomeState =
  | { hasCheckFailed: boolean; kind: "unresolved"; onCheck: Nullable<() => void> }
  | { kind: "checking" }
  | { kind: "unavailable" };

type UnknownOutcomeNoticeProps = {
  children?: ReactNode;
  state: Nullable<UnknownOutcomeState>;
};

export function UnknownOutcomeNotice({ children, state }: UnknownOutcomeNoticeProps) {
  const t = useTranslations("common.outcome");
  const tFilters = useTranslations("common.filters");
  const regionRef = useRef<HTMLDivElement>(null);
  const onCheck = state?.kind === "unresolved" ? state.onCheck : null;
  const isShown = state !== null;
  const kind = state?.kind;

  useEffect(() => {
    const region = regionRef.current;
    if (kind === undefined || region === null) return;
    focusWhenNothingFocused(region);
    if (region === document.activeElement) region.scrollIntoView({ block: "nearest" });
    if (kind === "checking") return;
    queueMicrotask(() => {
      if (!isFocusParkedAround(region)) return;
      region.focus();
      region.scrollIntoView({ block: "nearest" });
    });
  }, [kind]);

  return (
    <div
      className={
        !isShown
          ? "sr-only outline-none"
          : "flex scroll-mb-28 flex-col items-start gap-2 rounded-lg border border-border bg-secondary px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      }
      ref={regionRef}
      role="status"
      tabIndex={-1}
    >
      {state === null ? null : (
        <p className="flex items-start gap-2">
          <UiIcon
            aria-hidden
            className="mt-0.5 shrink-0 text-warning"
            name="alert-circle"
            size={16}
          />
          {t(state.kind)}
        </p>
      )}
      {state?.kind === "unresolved" ? (
        <>
          {state.hasCheckFailed ? <p className="text-error">{tFilters("loadError")}</p> : children}
          {onCheck === null ? null : (
            <Button
              className="h-auto min-h-11 whitespace-normal sm:min-h-8"
              onClick={(event) => {
                if (event.currentTarget === document.activeElement) regionRef.current?.focus();
                onCheck();
              }}
              type="button"
              variant="secondary"
            >
              {t("check")}
            </Button>
          )}
        </>
      ) : null}
    </div>
  );
}

function isFocusParkedAround(region: HTMLElement): boolean {
  const { activeElement } = document;
  return (
    activeElement !== null &&
    activeElement.matches("[role='dialog']") &&
    activeElement.contains(region)
  );
}
