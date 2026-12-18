"use client";

import type { Nullable, OwnershipStatus } from "@app/shared";

import { ownershipStatusUsesLoan } from "@app/shared";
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

import { StatusChipGroup } from "./status-chip-group";

const DEFAULT_OWNERSHIP_STATUS: OwnershipStatus = "owned";
const SELECTABLE_OWNERSHIP_STATUSES = ownershipStatuses.filter(
  (entry) => !ownershipStatusUsesLoan(entry.value),
);

type BookOwnershipStatusDialogProps = {
  bookCount: number;
  defaultValue?: OwnershipStatus;
  onConfirm: (ownershipStatus: OwnershipStatus) => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function BookOwnershipStatusDialog({
  bookCount,
  defaultValue,
  onConfirm,
  onOpenChange,
  open,
}: BookOwnershipStatusDialogProps) {
  const t = useTranslations("books.library.ownershipDialog");
  const tOptions = useTranslations("books.ownershipStatus.options");
  const [value, setValue] = useState<Nullable<OwnershipStatus>>(() =>
    initialSelection(defaultValue),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [syncedProps, setSyncedProps] = useState({ defaultValue, open });

  if (syncedProps.defaultValue !== defaultValue || syncedProps.open !== open) {
    setSyncedProps({ defaultValue, open });
    if (open) setValue(initialSelection(defaultValue));
  }

  const isOnLoan = defaultValue !== undefined && ownershipStatusUsesLoan(defaultValue);
  const nextStatus = value !== null && value !== defaultValue ? value : null;

  async function handleConfirm() {
    if (nextStatus === null) return;
    setIsSubmitting(true);
    try {
      await onConfirm(nextStatus);
      onOpenChange(false);
    } catch {
      return;
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog onOpenChange={(next) => !isSubmitting && onOpenChange(next)} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {isOnLoan ? t("loanLocked") : t("description", { count: bookCount })}
          </DialogDescription>
        </DialogHeader>
        {isOnLoan ? null : (
          <StatusChipGroup
            label={t("title")}
            onValueChange={(next) => {
              const match = SELECTABLE_OWNERSHIP_STATUSES.find((entry) => entry.value === next);
              if (!match) return;
              setValue(match.value);
            }}
            options={SELECTABLE_OWNERSHIP_STATUSES.map((entry) => ({
              icon: <UiIcon name={entry.icon} size={16} />,
              label: tOptions(entry.value),
              value: entry.value,
            }))}
            value={value ?? ""}
          />
        )}
        <DialogFooter>
          <Button disabled={isSubmitting} onClick={() => onOpenChange(false)} variant="secondary">
            {t("cancel")}
          </Button>
          <Button
            disabled={isSubmitting || nextStatus === null}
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

function initialSelection(defaultValue: OwnershipStatus | undefined): Nullable<OwnershipStatus> {
  if (defaultValue === undefined) return DEFAULT_OWNERSHIP_STATUS;
  if (ownershipStatusUsesLoan(defaultValue)) return null;
  return defaultValue;
}
