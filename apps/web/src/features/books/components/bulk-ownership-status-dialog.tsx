"use client";

import type { BulkOwnershipTarget, Nullable, OwnershipStatus } from "@app/shared";

import { BulkOwnershipTargetSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ownershipStatuses } from "@/lib/book-status";
import { focusFirstDialogField, keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";

import type { BulkOwnershipSkipReason } from "../model/bulk-ownership-eligibility";

import { bulkOwnershipEligibility, bulkRemovalLabel } from "../model/bulk-ownership-eligibility";
import { StatusChipGroup } from "./status-chip-group";

const SKIP_REASON_MESSAGES = [
  { key: "skippedSame", reason: "same" },
  { key: "skippedLoan", reason: "loan" },
  { key: "skippedTransit", reason: "transit" },
  { key: "skippedTransition", reason: "transition" },
] as const satisfies readonly { key: string; reason: BulkOwnershipSkipReason }[];

type BulkOwnershipStatusDialogProps = {
  bookCount: number;
  onConfirm: (ownershipStatus: BulkOwnershipTarget) => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  sourceStatuses: Nullable<readonly OwnershipStatus[]>;
};

export function BulkOwnershipStatusDialog({
  bookCount,
  onConfirm,
  onOpenChange,
  open,
  sourceStatuses,
}: BulkOwnershipStatusDialogProps) {
  const t = useTranslations("books.library.ownershipDialog");
  const [value, setValue] = useState<Nullable<BulkOwnershipTarget>>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [syncedOpen, setSyncedOpen] = useState(open);

  if (syncedOpen !== open) {
    setSyncedOpen(open);
    if (open) setValue(null);
  }

  const targets = BulkOwnershipTargetSchema.options.filter(
    (target) =>
      sourceStatuses === null ||
      bulkOwnershipEligibility({ sources: sourceStatuses, target }).eligible > 0,
  );
  const selected = value !== null && targets.includes(value) ? value : null;
  const eligibility =
    selected === null || sourceStatuses === null
      ? null
      : bulkOwnershipEligibility({ sources: sourceStatuses, target: selected });
  const isBlocked = targets.length === 0;
  const removalLabel = bulkRemovalLabel(sourceStatuses);

  const options = targets.flatMap((target) => {
    const entry = ownershipStatuses.find((status) => status.value === target);
    if (entry === undefined) return [];
    const label = target === "none" ? t(`targets.${removalLabel}`) : t(`targets.${target}`);
    return [{ icon: <UiIcon name={entry.icon} size={16} />, label, value: target }];
  });

  async function handleConfirm() {
    if (selected === null) return;
    setIsSubmitting(true);
    try {
      await onConfirm(selected);
      onOpenChange(false);
    } catch {
      return;
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog onOpenChange={(next) => !isSubmitting && onOpenChange(next)} open={open}>
      <DialogContent
        aria-busy={isSubmitting}
        className="sm:max-w-md"
        onOpenAutoFocus={(event) => {
          keepFocusInDialogWhileDisabled(event);
          focusFirstDialogField(event);
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("bulkDescription", { count: bookCount })}</DialogDescription>
        </DialogHeader>
        {isBlocked ? (
          <p className="text-sm text-error" role="alert">
            {t("blocked")}
          </p>
        ) : (
          <StatusChipGroup
            label={t("title")}
            onValueChange={(next) => {
              const match = targets.find((target) => target === next);
              if (match !== undefined) setValue(match);
            }}
            options={options}
            value={selected ?? ""}
          />
        )}
        {isBlocked ? null : (
          <div aria-live="polite" className="flex flex-col gap-1 text-sm text-muted-foreground">
            {sourceStatuses === null ? <p>{t("unknownSources")}</p> : null}
            {eligibility === null || sourceStatuses === null ? null : (
              <>
                <p className="font-medium text-foreground">
                  {t("eligible", { eligible: eligibility.eligible, total: sourceStatuses.length })}
                </p>
                {SKIP_REASON_MESSAGES.map(({ key, reason }) =>
                  eligibility.skipped[reason] > 0 ? (
                    <p key={reason}>{t(key, { count: eligibility.skipped[reason] })}</p>
                  ) : null,
                )}
                {selected === "none" && removalLabel === "removeMixed" ? (
                  <p>
                    {t("removeMixedHint", {
                      owned: sourceStatuses.filter((status) => status === "owned").length,
                      wanted: sourceStatuses.filter((status) => status === "want_to_buy").length,
                    })}
                  </p>
                ) : null}
              </>
            )}
            <p>{t("serverCheck")}</p>
          </div>
        )}
        <DialogFooter>
          <Button disabled={isSubmitting} onClick={() => onOpenChange(false)} variant="secondary">
            {t("cancel")}
          </Button>
          <Button
            disabled={isSubmitting || selected === null}
            loading={isSubmitting}
            onClick={() => void handleConfirm()}
          >
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
