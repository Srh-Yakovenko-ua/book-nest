"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef } from "react";

import type { SummaryCard } from "@/components/catalog/summary-cards";

import { SummaryDetails } from "@/components/catalog/summary-mobile";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { SummaryError } from "@/components/summary-error";
import { Button } from "@/components/ui/button";
import {
  MobilePageOverviewPanel,
  useMobilePageOverviewPanel,
} from "@/components/ui/mobile-page-overview-panel";

import type { RecordNoteImpression } from "../hooks/use-note-rediscovery-impression";
import type { PostFinishReview } from "../hooks/use-post-finish-review";
import type { NotesContextualContent } from "./notes-contextual-sidebar";

import { useSelectedNoteFullView } from "../hooks/use-note-full-view";
import { NoteFullViewDialog } from "./note-full-view-dialog";
import { NotesContextualOverview } from "./notes-contextual-overview";
import { NotesContextualSidebarSkeleton } from "./notes-contextual-sidebar";

type NotesOverviewPanelProps = {
  contextual: Nullable<NotesContextualContent>;
  focusFallbackRef: RefObject<Nullable<HTMLElement>>;
  isLoading: boolean;
  postFinishReview: PostFinishReview;
  recordImpression: RecordNoteImpression;
  summaryCards: Nullable<SummaryCard[]>;
};

export function NotesOverviewPanel({
  contextual,
  focusFallbackRef,
  isLoading,
  postFinishReview,
  recordImpression,
  summaryCards,
}: NotesOverviewPanelProps) {
  const t = useTranslations("notes.overview.panel");
  const tOverview = useTranslations("notes.overview");
  const overviewPanel = useMobilePageOverviewPanel();
  const fullView = useSelectedNoteFullView();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hasNothingToShow = !isLoading && summaryCards === null && contextual === null;
  const closeEmptyPanel = useEffectEvent(() =>
    overviewPanel.closeThen(() => focusFallbackRef.current?.focus()),
  );

  useEffect(() => {
    if (hasNothingToShow && overviewPanel.isOpen) closeEmptyPanel();
  }, [hasNothingToShow, overviewPanel.isOpen]);

  function returnFocusToTrigger() {
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  const panel: typeof overviewPanel = {
    closeThen: (action) => {
      returnFocusToTrigger();
      overviewPanel.closeThen(action);
    },
    isOpen: overviewPanel.isOpen,
    setOpen: (open) => {
      overviewPanel.setOpen(open);
      if (!open) returnFocusToTrigger();
    },
  };

  return (
    <>
      {hasNothingToShow ? null : (
        <Button
          aria-expanded={panel.isOpen}
          aria-haspopup="dialog"
          className="h-11 w-full justify-start gap-2 rounded-xl px-3.5 shadow-card"
          onClick={() => panel.setOpen(true)}
          ref={triggerRef}
          variant="secondary"
        >
          <UiIcon aria-hidden className="shrink-0 text-primary" name="chart" size={16} />
          <span className="flex-1 truncate text-left font-heading text-sm font-semibold text-ink">
            {t("trigger")}
          </span>
          <UiIcon
            aria-hidden
            className="shrink-0 text-muted-foreground"
            name="chevron-right"
            size={16}
          />
        </Button>
      )}

      <MobilePageOverviewPanel
        closeLabel={t("close")}
        loading={isLoading}
        panel={panel}
        subtitle={t("subtitle")}
        title={t("title")}
      >
        <div className="flex flex-col gap-4">
          {summaryCards === null ? null : (
            <SummaryDetails cards={summaryCards} title={t("summaryTitle")} />
          )}
          {contextual === null ? null : (
            <SummaryError
              state={contextual.kind === "error" ? { onRetry: contextual.onRetry } : null}
              title={tOverview("error")}
            >
              {contextual.kind === "retrying" ? <NotesContextualSidebarSkeleton /> : null}
              {contextual.kind === "ready" ? (
                <div className="flex flex-col gap-4">
                  <RefetchErrorBanner className="py-1.5 text-xs" state={contextual.refetchError} />
                  <NotesContextualOverview
                    onOpenNote={(note, trigger) =>
                      panel.closeThen(() => fullView.open(note, triggerRef.current ?? trigger))
                    }
                    overview={contextual.overview}
                    postFinishReview={postFinishReview}
                    recordImpression={recordImpression}
                    runAction={panel.closeThen}
                  />
                </div>
              ) : null}
            </SummaryError>
          )}
        </div>
      </MobilePageOverviewPanel>

      {fullView.note === null ? null : (
        <NoteFullViewDialog
          note={fullView.note}
          onOpenChange={fullView.onOpenChange}
          open={fullView.isOpen}
          triggerRef={fullView.triggerRef}
        />
      )}
    </>
  );
}
