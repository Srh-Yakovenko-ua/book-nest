"use client";

import type { BookView, Nullable, ReadingStatus } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";

import type { EmptyStateEntry, EmptyStateIllustration } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

import { requiresBookContextConsent } from "../model/characters-roster-query";

type BookContextGateProps = {
  book: BookView;
  children: ReactNode;
  illustration: EmptyStateIllustration;
};

export function BookContextGate({ book, children, illustration }: BookContextGateProps) {
  const t = useTranslations("common.spoiler.widerContext");
  const tCommon = useTranslations("common.confirmation");
  const tHelp = useTranslations("settings.spoilerProtection.help");
  const [openedFor, setOpenedFor] = useState<Nullable<ReadingStatus>>(null);
  const [confirming, setConfirming] = useState(false);
  const returnButtonRef = useRef<HTMLButtonElement>(null);
  const primaryButtonRef = useRef<HTMLButtonElement>(null);

  if (!requiresBookContextConsent(book)) return children;

  const opened = openedFor === book.readingStatus;
  const lockedState: EmptyStateEntry = {
    desc: tHelp("sources"),
    illu: illustration,
    primary: { icon: "eye", label: t("confirm") },
    title: t("unavailable"),
  };

  function openContext() {
    setOpenedFor(book.readingStatus);
  }

  function returnToProtected() {
    flushSync(() => setOpenedFor(null));
    primaryButtonRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-5">
      {opened ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-secondary/30 p-3">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-icon">
            <UiIcon name="eye" size={14} />
          </span>
          <p className="min-w-0 flex-1 basis-40 text-sm wrap-anywhere text-ink" role="status">
            {t("active", { book: book.title })}
          </p>
          <Button
            className="h-11 sm:h-8"
            onClick={returnToProtected}
            ref={returnButtonRef}
            variant="secondary"
          >
            <UiIcon name="eye-off" size={16} />
            {t("returnProtected")}
          </Button>
        </div>
      ) : (
        <EmptyState
          onPrimary={() => setConfirming(true)}
          place="section"
          primaryRef={primaryButtonRef}
          state={lockedState}
        />
      )}
      {opened ? children : null}
      <AlertDialog onOpenChange={setConfirming} open={confirming}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const focusTarget = opened ? returnButtonRef.current : primaryButtonRef.current;
            focusTarget?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogMedia>
              <UiIcon name="eye" size={24} />
            </AlertDialogMedia>
            <AlertDialogTitle>{t("title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("description", { book: book.title })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tCommon("cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={openContext}>{t("confirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
