"use client";

import type { LoanHistoryDetailView } from "@app/shared";

import { useTranslations } from "next-intl";

import { FormDialogBody, FormDialogFrame } from "@/components/form-dialog-frame";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";
import { assertNever } from "@/lib/assert-never";

import { useLoanHistoryDetail } from "../../api/use-loan-history-detail";
import { LoanHistoryNoteForm } from "./loan-history-note-form";
import { ReturnedDateForm } from "./returned-date-form";

export type LoanHistoryCorrectionMode = "date" | "note";

type LoanHistoryCorrectionDialogProps = {
  loanId: string;
  mode: LoanHistoryCorrectionMode;
  onCloseAutoFocus: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function LoanHistoryCorrectionDialog({
  loanId,
  mode,
  onCloseAutoFocus,
  onOpenChange,
  open,
}: LoanHistoryCorrectionDialogProps) {
  const tDate = useTranslations("loans.history.correctDate");
  const tNote = useTranslations("loans.history.editNote");
  const dialog = useFormDialog({ onClose: () => onOpenChange(false), open });
  const copy =
    mode === "date"
      ? { description: tDate("description"), title: tDate("title") }
      : { description: tNote("description"), title: tNote("title") };

  return (
    <FormDialogFrame
      {...dialog.frame}
      description={copy.description}
      onCloseAutoFocus={onCloseAutoFocus}
      size="standard"
      title={copy.title}
    >
      <CorrectionContent {...dialog.form} loanId={loanId} mode={mode} />
    </FormDialogFrame>
  );
}

function CorrectionContent({
  loanId,
  mode,
  ...controls
}: FormDialogControls & { loanId: string; mode: LoanHistoryCorrectionMode }) {
  const t = useTranslations("loans.history.detail");
  const tForm = useTranslations("common.form.errors");
  const detail = useLoanHistoryDetail(loanId);

  if (detail.data !== undefined) {
    return (
      <>
        {detail.isError ? (
          <div className="shrink-0 px-4 pt-4 sm:px-6">
            <RefetchErrorBanner
              message={tForm("refetch")}
              state={{ isRetrying: detail.isFetching, onRetry: () => void detail.refetch() }}
            />
          </div>
        ) : null}
        <CorrectionForm {...controls} loan={detail.data} mode={mode} />
      </>
    );
  }

  return (
    <FormDialogBody>
      {detail.isError ? (
        <div className="flex flex-col items-start gap-3" role="alert">
          <p className="text-sm text-muted-foreground">{t("error")}</p>
          <Button
            loading={detail.isFetching}
            onClick={() => void detail.refetch()}
            size="sm"
            type="button"
            variant="secondary"
          >
            <UiIcon name="refresh" size={16} />
            {t("retry")}
          </Button>
        </div>
      ) : (
        <div aria-busy className="flex flex-col gap-3" role="status">
          <span className="sr-only">{t("loading")}</span>
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-12 w-full rounded-md" />
        </div>
      )}
    </FormDialogBody>
  );
}

function CorrectionForm({
  mode,
  ...props
}: FormDialogControls & { loan: LoanHistoryDetailView; mode: LoanHistoryCorrectionMode }) {
  switch (mode) {
    case "date":
      return <ReturnedDateForm {...props} />;
    case "note":
      return <LoanHistoryNoteForm {...props} />;
    default:
      return assertNever(mode);
  }
}
