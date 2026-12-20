"use client";

import type { Nullable } from "@app/shared";
import type { ComponentProps, ReactNode } from "react";

import { Loader2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { UiIcon, type UiIconName } from "@/components/icons";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";
import { keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";
import { createLogger } from "@/lib/logger";
import { cn } from "@/lib/utils";

const logger = createLogger("destructive-confirmation");

const CONFIRMATION_LAYOUT = {
  button: "h-auto min-h-11 w-full whitespace-normal sm:w-auto",
  content:
    "flex max-h-[calc(100dvh_-_2rem_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))] w-[calc(100%-2rem)] flex-col overflow-hidden focus-visible:ring-3 focus-visible:ring-ring/50 data-[size=sm]:max-w-sm",
  footer:
    "shrink-0 flex-col group-data-[size=sm]/alert-dialog-content:flex sm:flex-row sm:group-data-[size=sm]/alert-dialog-content:justify-end",
  note: "flex items-start gap-2 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm",
  scrollArea: "-mx-6 flex min-h-0 flex-col gap-4 overflow-y-auto px-6",
  width: {
    impact: "data-[size=sm]:sm:max-w-xl",
    simple: "data-[size=sm]:sm:max-w-md",
  },
} as const;

export type BlockedResolver =
  | { href: ComponentProps<typeof Link>["href"]; label: string }
  | { label: string; onSelect: () => void };

export type ConfirmationPhase =
  | { kind: "blocked"; resolver?: BlockedResolver }
  | { kind: "error"; message: ReactNode }
  | { kind: "pending" }
  | { kind: "preview-error"; onRetryPreview: () => void }
  | { kind: "preview-loading" }
  | { kind: "ready" }
  | { kind: "reconciling" };

type DestructiveConfirmationProps = {
  actionVariant?: "default" | "destructive";
  cancelLabel?: string;
  canConfirm?: boolean;
  children?: ReactNode;
  confirmLabel: string;
  description: ReactNode;
  onCloseAutoFocus?: (event: Event) => void;
  onConfirm: () => Promise<void>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  pendingLabel: string;
  phase?: ConfirmationPhase;
  size?: keyof typeof CONFIRMATION_LAYOUT.width;
  title: ReactNode;
};

type PhaseSnapshot = {
  inFlight: boolean;
  kind: ConfirmationPhase["kind"];
  open: boolean;
};

type SubmitTrace = PhaseSnapshot & { blockedAfterSubmit: boolean };

const READY_PHASE: ConfirmationPhase = { kind: "ready" };

export function DestructiveConfirmation({
  actionVariant = "destructive",
  cancelLabel,
  canConfirm = true,
  children,
  confirmLabel,
  description,
  onCloseAutoFocus,
  onConfirm,
  onOpenChange,
  open,
  pendingLabel,
  phase = READY_PHASE,
  size = "simple",
  title,
}: DestructiveConfirmationProps) {
  const t = useTranslations("common");
  const submittingRef = useRef(false);
  const [submittedFrom, setSubmittedFrom] = useState<Nullable<ConfirmationPhase["kind"]>>(null);
  const locked = phase.kind === "pending" || submittedFrom === phase.kind;
  const canSubmit = canConfirm && !locked && (phase.kind === "ready" || phase.kind === "error");
  const blocked = phase.kind === "blocked";
  const announcesBlock = useBlockedAfterSubmit({
    inFlight: phase.kind === "pending" || submittedFrom !== null,
    kind: phase.kind,
    open,
  });
  const closeRef = useRef<Nullable<HTMLButtonElement>>(null);

  useEffect(() => {
    if (announcesBlock) closeRef.current?.focus();
  }, [announcesBlock]);

  async function confirm() {
    if (submittingRef.current || !canSubmit) return;
    submittingRef.current = true;
    setSubmittedFrom(phase.kind);
    try {
      await onConfirm();
    } catch (error) {
      logger.error("confirmation handler rejected", error);
    } finally {
      submittingRef.current = false;
      setSubmittedFrom(null);
    }
  }

  function changeOpen(next: boolean) {
    if (!next && locked) return;
    onOpenChange(next);
  }

  function keepOpenWhileLocked(event: KeyboardEvent) {
    if (locked) event.preventDefault();
  }

  return (
    <AlertDialog onOpenChange={changeOpen} open={open}>
      <AlertDialogContent
        className={cn(CONFIRMATION_LAYOUT.content, CONFIRMATION_LAYOUT.width[size])}
        onCloseAutoFocus={onCloseAutoFocus}
        onEscapeKeyDown={keepOpenWhileLocked}
        onOpenAutoFocus={keepFocusInDialogWhileDisabled}
        size="sm"
      >
        <div className={CONFIRMATION_LAYOUT.scrollArea}>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <UiIcon name={mediaIcon({ actionVariant, phase })} size={24} />
            </AlertDialogMedia>
            <AlertDialogTitle className="text-balance wrap-break-word">{title}</AlertDialogTitle>
            <AlertDialogDescription className="wrap-break-word">
              {description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {children}
          <PhaseNotice phase={phase} />
          {announcesBlock ? (
            <p className="sr-only" role="alert">
              {description}
            </p>
          ) : null}
        </div>

        <AlertDialogFooter className={CONFIRMATION_LAYOUT.footer}>
          <AlertDialogCancel asChild>
            <Button
              className={CONFIRMATION_LAYOUT.button}
              disabled={locked}
              ref={closeRef}
              variant="outline"
            >
              {cancelLabel ?? (blocked ? t("close") : t("confirmation.cancel"))}
            </Button>
          </AlertDialogCancel>
          {phase.kind === "blocked" ? (
            <ResolverAction onNavigate={() => onOpenChange(false)} resolver={phase.resolver} />
          ) : (
            <Button
              className={CONFIRMATION_LAYOUT.button}
              disabled={!canSubmit}
              loading={locked}
              onClick={() => void confirm()}
              variant={actionVariant}
            >
              {locked ? pendingLabel : confirmLabel}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function isBlockedAfterSubmit({
  current,
  previous,
}: {
  current: PhaseSnapshot;
  previous: SubmitTrace;
}): boolean {
  if (!current.open || current.kind !== "blocked") return false;
  if (previous.kind === "blocked") return previous.blockedAfterSubmit;
  return previous.open && previous.inFlight;
}

function mediaIcon({
  actionVariant,
  phase,
}: {
  actionVariant: DestructiveConfirmationProps["actionVariant"];
  phase: ConfirmationPhase;
}): UiIconName {
  if (phase.kind === "blocked") return "alert-circle";
  if (actionVariant === "destructive") return "alert-triangle";
  return "info";
}

function PhaseNote({ children }: { children: ReactNode }) {
  return (
    <p className={cn(CONFIRMATION_LAYOUT.note, "text-muted-foreground")}>
      <UiIcon className="mt-0.5" name="info" size={16} />
      <span className="min-w-0 wrap-break-word">{children}</span>
    </p>
  );
}

function PhaseNotice({ phase }: { phase: ConfirmationPhase }) {
  const t = useTranslations("common");

  switch (phase.kind) {
    case "blocked":
    case "pending":
    case "ready":
      return null;
    case "error":
      return (
        <p
          className={cn(CONFIRMATION_LAYOUT.note, "bg-destructive/10 text-destructive")}
          role="alert"
        >
          <UiIcon className="mt-0.5" name="alert-circle" size={16} />
          <span className="min-w-0 wrap-break-word">{phase.message}</span>
        </p>
      );
    case "preview-error":
      return (
        <>
          <div
            className="flex flex-col gap-3 rounded-lg bg-destructive/10 px-3 py-3 text-sm"
            role="alert"
          >
            <p className="flex items-start gap-2 font-medium text-destructive">
              <UiIcon className="mt-0.5" name="alert-circle" size={16} />
              <span className="min-w-0 wrap-break-word">{t("confirmation.previewError")}</span>
            </p>
            <Button
              className="h-auto min-h-11 w-full whitespace-normal"
              onClick={phase.onRetryPreview}
              variant="outline"
            >
              <UiIcon name="refresh" size={16} />
              {t("confirmation.retryPreview")}
            </Button>
          </div>
          <PhaseNote>{t("confirmation.previewErrorNote")}</PhaseNote>
        </>
      );
    case "preview-loading":
      return (
        <>
          <div
            className="flex flex-col gap-3 rounded-lg bg-secondary/50 px-3 py-3 text-sm"
            role="status"
          >
            <p className="flex items-center gap-2 font-medium text-foreground">
              <Loader2Icon aria-hidden className="size-4 shrink-0 animate-spin" />
              <span className="min-w-0 wrap-break-word">{t("confirmation.previewLoading")}</span>
            </p>
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <PhaseNote>{t("confirmation.previewLoadingNote")}</PhaseNote>
        </>
      );
    case "reconciling":
      return (
        <div className={CONFIRMATION_LAYOUT.note} role="status">
          <Loader2Icon aria-hidden className="mt-0.5 size-4 shrink-0 animate-spin" />
          <p className="flex min-w-0 flex-col gap-0.5">
            <span className="font-medium text-foreground">{t("outcome.unknownTitle")}</span>
            <span className="text-muted-foreground">{t("outcome.unknownDescription")}</span>
          </p>
        </div>
      );
    default:
      return assertNever(phase);
  }
}

function ResolverAction({
  onNavigate,
  resolver,
}: {
  onNavigate: () => void;
  resolver?: BlockedResolver;
}) {
  if (resolver === undefined) return null;
  if ("href" in resolver) {
    return (
      <Button asChild className={CONFIRMATION_LAYOUT.button}>
        <Link href={resolver.href} onClick={onNavigate}>
          {resolver.label}
        </Link>
      </Button>
    );
  }
  return (
    <Button className={CONFIRMATION_LAYOUT.button} onClick={resolver.onSelect}>
      {resolver.label}
    </Button>
  );
}

function useBlockedAfterSubmit(current: PhaseSnapshot): boolean {
  const [trace, setTrace] = useState<SubmitTrace>({ ...current, blockedAfterSubmit: false });
  if (
    trace.inFlight !== current.inFlight ||
    trace.kind !== current.kind ||
    trace.open !== current.open
  ) {
    setTrace({
      ...current,
      blockedAfterSubmit: isBlockedAfterSubmit({ current, previous: trace }),
    });
  }
  return trace.blockedAfterSubmit;
}
