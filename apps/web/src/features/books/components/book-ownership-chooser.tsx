"use client";

import type { BookDetailsView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { keepFocusInDialogWhileDisabled } from "@/lib/dialog-initial-focus";

import type { SingleTarget } from "../model/book-card-actions";
import type { OwnershipFormCommand } from "../model/book-ownership-action";

import { useBook } from "../api/use-book";
import { useOwnershipDirectCommand } from "../hooks/use-ownership-direct-command";
import { OwnershipCommandForm } from "./ownership-command-form";
import { OwnershipCommandList } from "./ownership-command-list";

type BookOwnershipChooserProps = {
  onClose: () => void;
  onSuccess: () => void;
  target: SingleTarget;
};

type CanonicalBook =
  { book: BookDetailsView; kind: "ready" } | { kind: "checking" } | { kind: "failed" };

type ChosenForm = { book: BookDetailsView; command: OwnershipFormCommand };

export function BookOwnershipChooser({ onClose, onSuccess, target }: BookOwnershipChooserProps) {
  const t = useTranslations("books.ownershipActions.chooser");
  const tOptions = useTranslations("books.ownershipStatus.options");
  const query = useBook(target.bookId, { refetchOnMount: "always" });
  const direct = useOwnershipDirectCommand();
  const [form, setForm] = useState<Nullable<ChosenForm>>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const canonical = canonicalBook(query);
  const isBusy = direct.pending !== null;

  if (form !== null) {
    return (
      <OwnershipCommandForm
        book={form.book}
        command={form.command}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && !isBusy) onClose();
      }}
      open
    >
      <DialogContent
        aria-busy={isBusy}
        className="sm:max-w-md"
        onOpenAutoFocus={(event) => {
          keepFocusInDialogWhileDisabled(event);
          event.preventDefault();
          titleRef.current?.focus();
        }}
        showCloseButton={!isBusy}
      >
        <DialogHeader>
          <DialogTitle ref={titleRef} tabIndex={-1}>
            {t("title")}
          </DialogTitle>
          <DialogDescription>
            {t("description", {
              title: canonical.kind === "ready" ? canonical.book.title : target.title,
            })}
          </DialogDescription>
        </DialogHeader>

        {canonical.kind === "checking" ? (
          <p className="text-sm text-muted-foreground" role="status">
            {t("checking")}
          </p>
        ) : null}

        {canonical.kind === "failed" ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-error" role="alert">
              {t("loadFailed")}
            </p>
            <Button onClick={() => void query.refetch()} size="sm" variant="secondary">
              {t("retry")}
            </Button>
          </div>
        ) : null}

        {canonical.kind === "ready" ? (
          <div
            className="flex flex-col gap-4"
            ref={(commands) => focusFirstCommandFromTitle({ commands, title: titleRef.current })}
          >
            <p className="text-sm text-muted-foreground">
              {t("current", { status: tOptions(canonical.book.ownershipStatus) })}
            </p>
            <OwnershipCommandList
              book={canonical.book}
              direct={direct}
              onDirectSuccess={() => {
                onSuccess();
                onClose();
              }}
              onOpenForm={(command) => setForm({ book: canonical.book, command })}
            />
          </div>
        ) : null}

        <DialogFooter>
          <Button disabled={isBusy} onClick={onClose} variant="ghost">
            {t("cancel")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function canonicalBook(query: {
  data: BookDetailsView | undefined;
  isError: boolean;
  isFetchedAfterMount: boolean;
  isFetching: boolean;
}): CanonicalBook {
  if (query.isError) return query.isFetching ? { kind: "checking" } : { kind: "failed" };
  if (query.data !== undefined && query.isFetchedAfterMount) {
    return { book: query.data, kind: "ready" };
  }
  return { kind: "checking" };
}

function focusFirstCommandFromTitle({
  commands,
  title,
}: {
  commands: Nullable<HTMLDivElement>;
  title: Nullable<HTMLHeadingElement>;
}) {
  if (commands === null || title === null || document.activeElement !== title) return;
  commands.querySelector<HTMLElement>("button:not([disabled]), a[href]")?.focus();
}
