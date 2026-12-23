"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { Button } from "@/components/ui/button";
import { focusWhenNothingFocused } from "@/lib/focus-on-mount";

type RepeatCreateActionProps = {
  disabled: boolean;
  onConfirm: () => void;
};

export function RepeatCreateAction({ disabled, onConfirm }: RepeatCreateActionProps) {
  const t = useTranslations("common.outcome");
  const tConfirmation = useTranslations("common.confirmation");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isConfirmedRef = useRef(false);
  const [open, setOpen] = useState(false);

  function returnFocus(event: Event) {
    const button = buttonRef.current;
    if (!button?.isConnected) return;
    event.preventDefault();
    if (isConfirmedRef.current) focusWhenNothingFocused(button);
    else button.focus();
  }

  function confirm() {
    isConfirmedRef.current = true;
    onConfirm();
  }

  return (
    <>
      <Button
        className="h-auto min-h-11 whitespace-normal sm:min-h-8"
        disabled={disabled}
        onClick={() => {
          isConfirmedRef.current = false;
          setOpen(true);
        }}
        ref={buttonRef}
        type="button"
        variant="secondary"
      >
        {t("repeat")}
      </Button>
      <DiscardChangesDialog
        cancelLabel={tConfirmation("cancel")}
        confirmLabel={t("repeatConfirm")}
        description={t("repeatDescription")}
        onCloseAutoFocus={returnFocus}
        onConfirm={confirm}
        onOpenChange={setOpen}
        open={open}
        title={t("repeatTitle")}
      />
    </>
  );
}
