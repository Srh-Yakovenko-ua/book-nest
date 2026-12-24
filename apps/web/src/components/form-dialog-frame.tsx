"use client";

import type { Nullable } from "@app/shared";
import type { ComponentProps, FormEvent, ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { DiscardChangesDialog } from "@/components/discard-changes-dialog";
import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDialogReturnFocus } from "@/hooks/use-dialog-return-focus";
import { useVisibleViewport } from "@/hooks/use-visible-viewport-style";
import { focusFirstDialogField, keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";
import { loopTabWhileNestedLayerPausesRadixTrap } from "@/lib/loop-tab-while-nested-layer-pauses-trap";
import { cn } from "@/lib/utils";

const DIALOG_WIDTH = {
  compact: "sm:max-w-sm",
  extended: "sm:max-w-lg",
  long: "sm:max-w-[min(var(--container-2xl),calc(100%-2rem))]",
  reading: "sm:max-w-xl",
  standard: "sm:max-w-md",
  wide: "sm:max-w-[min(var(--container-3xl),calc(100%-2rem))]",
} as const;

const FRAME_LAYOUT = {
  action:
    "h-auto min-h-11 grow basis-32 whitespace-normal sm:min-h-10 sm:grow-0 sm:basis-auto sm:px-4",
  crampedRegion: "cramped:flex-none cramped:overflow-visible",
  crampedShell: "cramped:block cramped:overflow-y-auto",
  touchControls:
    "max-sm:**:data-[slot=input]:h-11 max-sm:**:data-[slot=input]:text-base max-sm:**:data-[slot=select-trigger]:h-11 max-sm:**:data-[slot=textarea]:text-base",
} as const;

type FormDialogFooterProps = {
  cancelLabel?: string;
  children?: ReactNode;
  hint?: string;
  isBusy?: boolean;
  isSubmitDisabled?: boolean;
  onCancel: () => void;
  submitLabel: string;
  submitVariant?: "default" | "destructive";
};

type FormDialogFormProps = Omit<ComponentProps<"form">, "noValidate" | "onSubmit"> & {
  isBusy?: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

type FormDialogFrameProps = {
  children: ReactNode;
  className?: string;
  contentRef?: RefObject<Nullable<HTMLDivElement>>;
  description?: ReactNode;
  discardDialog?: ComponentProps<typeof DiscardChangesDialog>;
  headerStart?: ReactNode;
  initialFocus?: (event: Event) => void;
  isBusy?: boolean;
  isDescriptionHidden?: boolean;
  onCloseAutoFocus?: (event: Event) => void;
  onRequestClose: () => void;
  open: boolean;
  size: keyof typeof DIALOG_WIDTH;
  title: ReactNode;
};

export function FormDialogBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:px-6",
        FRAME_LAYOUT.crampedRegion,
        FRAME_LAYOUT.touchControls,
        className,
      )}
      data-slot="form-dialog-body"
      {...props}
    />
  );
}

export function FormDialogFooter({
  cancelLabel,
  children,
  hint,
  isBusy = false,
  isSubmitDisabled = false,
  onCancel,
  submitLabel,
  submitVariant = "default",
}: FormDialogFooterProps) {
  const t = useTranslations("common.form");
  const hintId = useId();

  return (
    <div
      className="flex shrink-0 flex-col gap-2 border-t border-border px-4 pt-3 pb-[max(--spacing(3),env(safe-area-inset-bottom))] sm:px-6"
      data-slot="form-dialog-footer"
    >
      {children}
      <p
        aria-live="polite"
        className={hint === undefined ? "sr-only" : "text-xs text-muted-foreground sm:text-right"}
        id={hintId}
      >
        {hint}
      </p>
      <span aria-live="polite" className="sr-only">
        {isBusy ? t("saving") : null}
      </span>
      <div className="flex flex-wrap gap-2.5 sm:justify-end">
        <Button
          className={FRAME_LAYOUT.action}
          disabled={isBusy}
          onClick={() => onCancel()}
          type="button"
          variant="secondary"
        >
          {cancelLabel ?? t("cancel")}
        </Button>
        <Button
          aria-describedby={hint === undefined ? undefined : hintId}
          className={FRAME_LAYOUT.action}
          disabled={isBusy || isSubmitDisabled}
          loading={isBusy}
          type="submit"
          variant={submitVariant}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

export function FormDialogForm({
  children,
  className,
  isBusy = false,
  onSubmit,
  ...props
}: FormDialogFormProps) {
  function submitOnlyThisForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (isBusy) return;
    onSubmit(event);
  }

  return (
    <form
      className={cn("flex min-h-0 flex-1 flex-col", FRAME_LAYOUT.crampedRegion, className)}
      noValidate
      onSubmit={submitOnlyThisForm}
      {...props}
    >
      <fieldset className="contents" disabled={isBusy} role="presentation">
        {children}
      </fieldset>
    </form>
  );
}

export function FormDialogFrame({
  children,
  className,
  contentRef,
  description,
  discardDialog,
  headerStart,
  initialFocus = focusFirstDialogField,
  isBusy = false,
  isDescriptionHidden = false,
  onCloseAutoFocus,
  onRequestClose,
  open,
  size,
  title,
}: FormDialogFrameProps) {
  const t = useTranslations("common");
  const visibleViewport = useVisibleViewport({ isEnabled: open });
  const returnFocus = useDialogReturnFocus({ onCloseAutoFocus, open });

  return (
    <>
      <Dialog
        onOpenChange={(next) => {
          if (!next && !isBusy) onRequestClose();
        }}
        open={open}
      >
        <DialogContent
          className={cn(
            "flex max-h-[min(90dvh,calc(var(--visible-viewport-height,100dvh)-2rem))] max-w-[calc(100%-clamp(1.5rem,100vw-21rem,2rem))] flex-col gap-0 overflow-hidden p-0",
            FRAME_LAYOUT.crampedShell,
            DIALOG_WIDTH[size],
            className,
          )}
          data-cramped={visibleViewport.isCramped}
          onCloseAutoFocus={returnFocus}
          onKeyDown={loopTabWhileNestedLayerPausesRadixTrap}
          onOpenAutoFocus={(event) => {
            keepFocusInDialogWhileDisabled(event);
            initialFocus(event);
          }}
          ref={contentRef}
          showCloseButton={false}
          style={visibleViewport.style}
          {...(description === undefined ? { "aria-describedby": undefined } : {})}
        >
          <DialogHeader className="shrink-0 border-b border-border py-4 pr-14 pl-4 text-left sm:py-5 sm:pr-16 sm:pl-6">
            {headerStart}
            <DialogTitle className="leading-snug break-words">{title}</DialogTitle>
            {description === undefined ? null : (
              <DialogDescription className={isDescriptionHidden ? "sr-only" : undefined}>
                {description}
              </DialogDescription>
            )}
          </DialogHeader>
          {children}
          <Button
            aria-label={t("close")}
            className="absolute top-2 right-2 size-11 text-muted-foreground hover:text-ink sm:top-3.5 sm:right-3.5 sm:size-9"
            disabled={isBusy}
            onClick={onRequestClose}
            size="icon"
            type="button"
            variant="ghost"
          >
            <UiIcon aria-hidden name="x" size={16} />
          </Button>
        </DialogContent>
      </Dialog>
      {discardDialog === undefined ? null : <DiscardChangesDialog {...discardDialog} />}
    </>
  );
}
