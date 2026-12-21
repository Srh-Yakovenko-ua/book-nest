"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import { flushSync } from "react-dom";

import { UiIcon } from "@/components/icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export type TimelineBulkRevealControl =
  | { kind: "active"; onRestore: () => void; scopeLabel: string }
  | { kind: "available"; onConfirm: () => void; scopeLabel: string }
  | { kind: "unavailable" };

type ReadingPositionControlsProps = {
  bulk: TimelineBulkRevealControl;
  recap: Nullable<RecapControl>;
};

type RecapControl = {
  isActive: boolean;
  onChange: (recap: boolean) => void;
};

export function ReadingPositionControls({ bulk, recap }: ReadingPositionControlsProps) {
  const t = useTranslations("timeline");
  const tCommon = useTranslations("common");
  const showAllRef = useRef<HTMLButtonElement>(null);
  const hideSpoilersRef = useRef<HTMLButtonElement>(null);
  const scopeLabel = bulk.kind === "unavailable" ? "" : bulk.scopeLabel;

  function restore() {
    if (bulk.kind !== "active") return;
    flushSync(() => bulk.onRestore());
    showAllRef.current?.focus();
  }

  function focusAfterConfirmation(event: Event) {
    const hideSpoilers = hideSpoilersRef.current;
    if (hideSpoilers === null) return;
    event.preventDefault();
    hideSpoilers.focus();
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {recap === null ? null : (
        <Button
          aria-pressed={recap.isActive}
          onClick={() => recap.onChange(!recap.isActive)}
          size="sm"
          type="button"
          variant={recap.isActive ? "default" : "secondary"}
        >
          <UiIcon name="clock" size={14} />
          {t("recap")}
        </Button>
      )}

      <AlertDialog>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:ml-auto">
          {bulk.kind === "active" ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                <UiIcon className="text-icon" name="eye" size={14} />
                {t("bulkReveal.active")}
              </span>
              <Button
                className="h-11 sm:h-8"
                onClick={restore}
                ref={hideSpoilersRef}
                size="sm"
                type="button"
                variant="secondary"
              >
                <UiIcon name="eye-off" size={14} />
                {t("bulkReveal.restore")}
              </Button>
            </>
          ) : (
            <AlertDialogTrigger asChild>
              <Button
                className="h-11 sm:h-8"
                disabled={bulk.kind === "unavailable"}
                ref={showAllRef}
                size="sm"
                type="button"
                variant="secondary"
              >
                <UiIcon name="eye" size={14} />
                {t("bulkReveal.action")}
              </Button>
            </AlertDialogTrigger>
          )}
        </div>

        <AlertDialogContent onCloseAutoFocus={focusAfterConfirmation}>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <UiIcon name="eye" size={24} />
            </AlertDialogMedia>
            <AlertDialogTitle>{t("bulkReveal.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("bulkReveal.description", { scope: scopeLabel })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("confirmation.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (bulk.kind === "available") bulk.onConfirm();
              }}
            >
              {t("bulkReveal.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
