"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { SelectionCheck } from "@/lib/selection-check";

import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

type SelectionCheckStatusProps = {
  check: SelectionCheck;
  onRetry: () => void;
};

export function SelectionCheckStatus({ check, onRetry }: SelectionCheckStatusProps) {
  const t = useTranslations("common");
  const statusRef = useRef<HTMLDivElement>(null);
  const text = statusText();

  function statusText(): Nullable<string> {
    switch (check.kind) {
      case "checking":
        return t("selectionCheck.checking");
      case "failed":
        return t("selectionCheck.failed");
      case "settled":
        return check.dropped === null ? null : t(`selectionCheck.dropped.${check.dropped}`);
      default:
        return assertNever(check);
    }
  }

  return (
    <div
      className={cn(
        "outline-none",
        text === null ? "sr-only" : "flex min-w-0 flex-wrap items-center gap-2 text-sm",
      )}
      ref={statusRef}
      tabIndex={-1}
    >
      {check.kind === "checking" ? <Spinner size="sm" /> : null}
      <p
        className={cn(
          "min-w-0 wrap-anywhere",
          check.kind === "failed" ? "text-error" : "text-muted-foreground",
        )}
        role="status"
      >
        {text}
      </p>
      {check.kind === "failed" ? (
        <Button
          className="max-sm:min-h-11"
          onClick={() => {
            statusRef.current?.focus();
            onRetry();
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          {t("retry")}
        </Button>
      ) : null}
    </div>
  );
}
