"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";
import { useSubmissionOutcome } from "@/hooks/use-submission-outcome";
import { keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";

import { useReadFreshBook } from "../api/use-book";
import { useBookMutationSync } from "../api/use-book-mutation-sync";
import { useCancelDelivery } from "../api/use-delivery";
import { useDeliveryErrorText } from "../hooks/use-delivery-error-text";

const CANCEL_REASON_MAX = 500;

type CancelDeliveryDialogProps = {
  bookId: string;
  bookTitle: string;
  deliveryId: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function CancelDeliveryDialog({
  bookId,
  bookTitle,
  deliveryId,
  onOpenChange,
  open,
}: CancelDeliveryDialogProps) {
  const [isSaving, setIsSaving] = useState(false);

  return (
    <Dialog onOpenChange={(next) => !isSaving && onOpenChange(next)} open={open}>
      <DialogContent
        aria-busy={isSaving}
        className="sm:max-w-md"
        onOpenAutoFocus={keepFocusInDialogWhileDisabled}
      >
        {open ? (
          <CancelForm
            bookId={bookId}
            bookTitle={bookTitle}
            deliveryId={deliveryId}
            onDone={() => onOpenChange(false)}
            onPendingChange={setIsSaving}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CancelForm({
  bookId,
  bookTitle,
  deliveryId,
  onDone,
  onPendingChange,
}: {
  bookId: string;
  bookTitle: string;
  deliveryId: string;
  onDone: () => void;
  onPendingChange: (isPending: boolean) => void;
}) {
  const t = useTranslations("books.details.delivery.cancelDialog");
  const deliveryErrorText = useDeliveryErrorText();
  const cancelDelivery = useCancelDelivery();
  const readFreshBook = useReadFreshBook();
  const syncBook = useBookMutationSync();
  const { isChecking, isUnresolved, notice, submit } = useSubmissionOutcome();
  const [keepAsWantToBuy, setKeepAsWantToBuy] = useState(true);
  const [cancelReason, setCancelReason] = useState("");
  const [serverError, setServerError] = useState<null | string>(null);

  function onConfirm() {
    if (isUnresolved) return;
    setServerError(null);
    onPendingChange(true);
    const trimmedReason = cancelReason.trim();
    const request = {
      deliveryId,
      id: bookId,
      payload: {
        cancelReason: trimmedReason.length > 0 ? trimmedReason : undefined,
        keepAsWantToBuy,
      },
    };
    void submit({
      onRejected: ({ error, isMounted }) => {
        if (isMounted) setServerError(deliveryErrorText(error));
        else toast.error(deliveryErrorText(error));
      },
      onSaved: ({ isMounted }) => {
        if (isMounted) onDone();
      },
      refreshVerified: () => syncBook({ id: bookId }),
      verify: async () => (await readFreshBook(bookId)).delivery.active?.id !== deliveryId,
      write: () => cancelDelivery.mutateAsync(request).finally(() => onPendingChange(false)),
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>{t("description", { title: bookTitle })}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-1">
        <label className="flex cursor-pointer items-center gap-3">
          <Checkbox
            aria-describedby="keep-as-want-to-buy-hint"
            checked={keepAsWantToBuy}
            onCheckedChange={(next) => setKeepAsWantToBuy(next === true)}
          />
          <span className="text-sm text-foreground">{t("keepAsWantToBuy")}</span>
        </label>
        <p className="pl-7 text-xs text-muted-foreground" id="keep-as-want-to-buy-hint">
          {keepAsWantToBuy ? t("keepAsWantToBuyOn") : t("keepAsWantToBuyOff")}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="cancel-reason">{t("reasonLabel")}</Label>
        <Textarea
          aria-describedby="cancel-reason-counter"
          id="cancel-reason"
          maxLength={CANCEL_REASON_MAX}
          onChange={(event) => setCancelReason(event.target.value)}
          placeholder={t("reasonPlaceholder")}
          value={cancelReason}
        />
        <span
          className="ml-auto text-xs text-muted-foreground tabular-nums"
          id="cancel-reason-counter"
        >
          {cancelReason.length}/{CANCEL_REASON_MAX}
        </span>
      </div>

      {serverError === null ? null : (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {serverError}
        </p>
      )}

      <UnknownOutcomeNotice state={notice} />

      <DialogFooter>
        <Button
          disabled={cancelDelivery.isPending}
          onClick={onDone}
          type="button"
          variant="secondary"
        >
          {t("keep")}
        </Button>
        <Button
          disabled={cancelDelivery.isPending || isChecking || isUnresolved}
          loading={cancelDelivery.isPending}
          onClick={onConfirm}
          type="button"
          variant="destructive"
        >
          {t("confirm")}
        </Button>
      </DialogFooter>
    </div>
  );
}
