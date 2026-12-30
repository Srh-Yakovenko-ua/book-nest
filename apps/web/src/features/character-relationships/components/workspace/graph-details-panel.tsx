"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import type { WorkspaceWidthClass } from "./use-workspace-width-class";

type GraphDetailsPanelProps = {
  appearance: "default" | "person";
  autoFocus: boolean;
  children: ReactNode;
  focusKey?: string;
  focusMemoryRef?: RefObject<Nullable<string>>;
  header?: ReactNode;
  heading?: string;
  headingVariant?: "display" | "label";
  id?: string;
  labels?: { close: string; description: string };
  mediumPlacement?: "column" | "overlay";
  onClose: () => void;
  onRestoreFocus: () => void;
  open: boolean;
  title: string;
  widthClass: WorkspaceWidthClass;
};

const PANEL_STYLES = {
  body: "flex min-h-0 flex-1 scroll-pb-20 flex-col gap-3.5 overflow-x-hidden overflow-y-auto overscroll-contain p-4",
  close: "size-11 shrink-0",
  default: {
    body: "flex min-h-0 flex-1 scroll-pb-20 flex-col gap-4 overflow-y-auto p-4",
    medium:
      "absolute inset-y-2 right-2 z-10 w-full max-w-sm rounded-2xl border border-border bg-card shadow-lg",
    wide: "w-full rounded-2xl border border-border bg-card",
  },
  person: {
    column: "absolute inset-0 rounded-2xl border border-border bg-card shadow-card",
    overlay:
      "absolute inset-y-2 right-2 z-10 w-full max-w-sm rounded-2xl border border-border bg-card shadow-pop",
  },
  personHeader:
    "flex shrink-0 items-center justify-between gap-2 border-b border-border py-1 pr-1.5 pl-4",
  personHeading: {
    display: "font-heading text-xl font-semibold text-ink",
    label: "font-sans text-sm font-medium text-muted-foreground",
  },
} as const;

export function GraphDetailsPanel({
  appearance,
  autoFocus,
  children,
  focusKey,
  focusMemoryRef,
  header,
  heading,
  headingVariant = "label",
  id,
  labels,
  mediumPlacement = "overlay",
  onClose,
  onRestoreFocus,
  open,
  title,
  widthClass,
}: GraphDetailsPanelProps) {
  const t = useTranslations("relationships.workspace.panel");
  const copy = labels ?? { close: t("close"), description: t("description") };
  const closeButton = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const isInline = open && widthClass !== "compact";
  const shouldFocus = isInline && autoFocus;
  const isPersonSheet = widthClass === "compact" && appearance === "person";
  const shouldRecoverSheetFocus = open && autoFocus && isPersonSheet;
  const memoryKey = focusKey ?? title;

  useEffect(() => {
    if (!shouldFocus) {
      if (focusMemoryRef !== undefined) focusMemoryRef.current = null;
      return;
    }
    if (focusMemoryRef !== undefined) {
      if (focusMemoryRef.current === memoryKey) return;
      focusMemoryRef.current = memoryKey;
    }
    closeButton.current?.focus();
  }, [focusMemoryRef, memoryKey, shouldFocus]);

  useEffect(() => {
    if (body.current !== null) body.current.scrollTop = 0;
  }, [memoryKey]);

  useEffect(() => {
    const button = closeButton.current;
    if (!shouldRecoverSheetFocus || button === null) return;
    const { activeElement } = document;
    const isFocusLost =
      activeElement === null ||
      activeElement === document.body ||
      activeElement === button.closest('[role="dialog"]');
    if (!isFocusLost) return;
    button.focus();
  }, [memoryKey, shouldRecoverSheetFocus]);

  if (isPersonSheet) {
    return (
      <Sheet
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        open={open}
      >
        <SheetContent
          className="group/panel max-h-4/5 gap-0 safe-bottom"
          data-compact
          id={id}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onRestoreFocus();
          }}
          onEscapeKeyDown={keepOpenWhileClearingField}
          showCloseButton={false}
          side="bottom"
        >
          <div className={PANEL_STYLES.personHeader}>
            {header === undefined ? (
              <p aria-hidden className={PANEL_STYLES.personHeading[headingVariant]}>
                {heading ?? title}
              </p>
            ) : (
              <div aria-hidden className="flex min-w-0 flex-1">
                {header}
              </div>
            )}
            <SheetTitle className="sr-only">{title}</SheetTitle>
            <SheetDescription className="sr-only">{copy.description}</SheetDescription>
            <SheetClose asChild>
              <Button
                aria-label={copy.close}
                className={PANEL_STYLES.close}
                ref={closeButton}
                size="icon"
                type="button"
                variant="ghost"
              >
                <UiIcon name="x" size={18} />
              </Button>
            </SheetClose>
          </div>
          <div className={PANEL_STYLES.body} data-graph-panel-body ref={body}>
            {children}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  if (widthClass === "compact") {
    return (
      <Sheet
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        open={open}
      >
        <SheetContent
          className="group/panel max-h-4/5 scroll-pb-20 overflow-y-auto safe-bottom"
          data-compact
          data-graph-panel-body
          id={id}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onRestoreFocus();
          }}
          onEscapeKeyDown={keepOpenWhileClearingField}
          showCloseButton={false}
          side="bottom"
        >
          <SheetHeader className="flex-row items-center justify-between gap-2 py-1 pr-1.5 pl-4 text-left">
            <SheetTitle className="min-w-0 break-words">{title}</SheetTitle>
            <SheetDescription className="sr-only">{copy.description}</SheetDescription>
            <SheetClose asChild>
              <Button
                aria-label={copy.close}
                className={PANEL_STYLES.close}
                size="icon"
                type="button"
                variant="ghost"
              >
                <UiIcon name="x" size={18} />
              </Button>
            </SheetClose>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">{children}</div>
        </SheetContent>
      </Sheet>
    );
  }

  if (!open) return null;

  if (appearance === "person") {
    const personPlacement = widthClass === "wide" ? "column" : mediumPlacement;

    return (
      <aside
        aria-label={title}
        className={cn(
          "flex min-h-0 flex-col overflow-hidden",
          PANEL_STYLES.person[personPlacement],
        )}
        id={id}
      >
        <div className={PANEL_STYLES.personHeader}>
          {header ?? (
            <h2 className={PANEL_STYLES.personHeading[headingVariant]}>{heading ?? title}</h2>
          )}
          <Button
            aria-label={copy.close}
            className={PANEL_STYLES.close}
            onClick={() => {
              onClose();
              onRestoreFocus();
            }}
            ref={closeButton}
            size="icon"
            type="button"
            variant="ghost"
          >
            <UiIcon name="x" size={18} />
          </Button>
        </div>
        <div className={PANEL_STYLES.body} data-graph-panel-body ref={body}>
          {children}
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label={title}
      className={cn("flex flex-col overflow-hidden", PANEL_STYLES.default[widthClass])}
      id={id}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="min-w-0 truncate font-sans text-base font-semibold">{title}</h2>
        <Button
          aria-label={copy.close}
          onClick={() => {
            onClose();
            onRestoreFocus();
          }}
          ref={closeButton}
          size="icon"
          type="button"
          variant="ghost"
        >
          <UiIcon name="x" size={16} />
        </Button>
      </div>
      <div className={PANEL_STYLES.default.body} data-graph-panel-body ref={body}>
        {children}
      </div>
    </aside>
  );
}

function keepOpenWhileClearingField(event: KeyboardEvent): void {
  const { target } = event;
  const isFilledField =
    (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) &&
    target.value !== "";
  if (isFilledField) event.preventDefault();
}
