"use client";

import type { BulkOwnershipTarget, Nullable, OwnershipStatus } from "@app/shared";

import { BulkOwnershipTargetSchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import {
  FormDialogBody,
  FormDialogFooter,
  FormDialogForm,
  FormDialogFrame,
} from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { useReportCloseGuardDraft } from "@/hooks/use-close-guard";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { ownershipStatuses } from "@/lib/book-status";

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
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  return (
    <FormDialogFrame
      {...frame}
      description={t("bulkDescription", { count: bookCount })}
      size="standard"
      title={t("title")}
    >
      <BulkOwnershipForm {...form} onConfirm={onConfirm} sourceStatuses={sourceStatuses} />
    </FormDialogFrame>
  );
}

function BulkOwnershipForm({
  onCancel,
  onConfirm,
  onDone,
  onDraftChange,
  sourceStatuses,
}: FormDialogControls & Pick<BulkOwnershipStatusDialogProps, "onConfirm" | "sourceStatuses">) {
  const t = useTranslations("books.library.ownershipDialog");
  const [value, setValue] = useState<Nullable<BulkOwnershipTarget>>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isRunningRef = useRef(false);

  useReportCloseGuardDraft(onDraftChange, { isDirty: false, isPending: isSubmitting });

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
    if (selected === null || isRunningRef.current) return;
    isRunningRef.current = true;
    setIsSubmitting(true);
    try {
      await onConfirm(selected);
      onDone();
    } catch {
      return;
    } finally {
      isRunningRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <FormDialogForm isBusy={isSubmitting} onSubmit={() => void handleConfirm()}>
      <FormDialogBody>
        {isBlocked ? (
          <p className="text-sm text-error" role="alert">
            {t("blocked")}
          </p>
        ) : (
          <>
            <StatusChipGroup
              label={t("title")}
              onValueChange={(next) => {
                const match = targets.find((target) => target === next);
                if (match !== undefined) setValue(match);
              }}
              options={options}
              value={selected ?? ""}
            />
            <div aria-live="polite" className="flex flex-col gap-1 text-sm text-muted-foreground">
              {sourceStatuses === null ? <p>{t("unknownSources")}</p> : null}
              {eligibility === null || sourceStatuses === null ? null : (
                <>
                  <p className="font-medium text-foreground">
                    {t("eligible", {
                      eligible: eligibility.eligible,
                      total: sourceStatuses.length,
                    })}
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
          </>
        )}
      </FormDialogBody>
      <FormDialogFooter
        isBusy={isSubmitting}
        isSubmitDisabled={selected === null}
        onCancel={onCancel}
        submitLabel={t("confirm")}
      />
    </FormDialogForm>
  );
}
