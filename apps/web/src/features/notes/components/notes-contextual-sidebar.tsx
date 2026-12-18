"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { RefetchErrorState } from "@/components/refetch-error-banner";

import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { SummaryError } from "@/components/summary-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useRefocusWhenRemoved } from "@/hooks/use-refocus-when-removed";

import type { RecordNoteImpression } from "../hooks/use-note-rediscovery-impression";
import type { PostFinishReview } from "../hooks/use-post-finish-review";
import type { NotesOverview } from "../model/notes-overview";

import { useSelectedNoteFullView } from "../hooks/use-note-full-view";
import { NoteFullViewDialog } from "./note-full-view-dialog";
import { NotesContextualOverview } from "./notes-contextual-overview";

export type NotesContextualContent =
  | { kind: "error"; onRetry: () => void }
  | { kind: "ready"; overview: NotesOverview; refetchError: Nullable<RefetchErrorState> }
  | { kind: "retrying" };

type NotesContextualSidebarProps = {
  contextual: NotesContextualContent;
  focusFallbackRef: RefObject<Nullable<HTMLElement>>;
  postFinishReview: PostFinishReview;
  recordImpression: RecordNoteImpression;
};

export function NotesContextualSidebar({
  contextual,
  focusFallbackRef,
  postFinishReview,
  recordImpression,
}: NotesContextualSidebarProps) {
  const t = useTranslations("notes.overview");
  const fullView = useSelectedNoteFullView();
  const sidebarRef = useRefocusWhenRemoved<HTMLElement>(() => focusFallbackRef.current?.focus());

  return (
    <aside aria-label={t("label")} className="flex min-w-0 flex-col" ref={sidebarRef}>
      <SummaryError
        state={contextual.kind === "error" ? { onRetry: contextual.onRetry } : null}
        title={t("error")}
      >
        {contextual.kind === "retrying" ? <NotesContextualSidebarSkeleton /> : null}
        {contextual.kind === "ready" ? (
          <div className="flex min-w-0 flex-col gap-2.5">
            <RefetchErrorBanner className="py-1.5 text-xs" state={contextual.refetchError} />
            <div className="grid min-w-0 items-start gap-4 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] xl:grid-cols-1">
              <NotesContextualOverview
                onOpenNote={fullView.open}
                overview={contextual.overview}
                postFinishReview={postFinishReview}
                recordImpression={recordImpression}
              />
            </div>
          </div>
        ) : null}
      </SummaryError>

      {fullView.note === null ? null : (
        <NoteFullViewDialog
          note={fullView.note}
          onOpenChange={fullView.onOpenChange}
          open={fullView.isOpen}
          triggerRef={fullView.triggerRef}
        />
      )}
    </aside>
  );
}

const CONTEXTUAL_SKELETON_BLOCKS = ["first", "second"] as const;

export function NotesContextualSidebarSkeleton() {
  return (
    <div
      aria-hidden
      className="flex min-w-0 flex-col gap-4"
      data-slot="notes-contextual-placeholder"
    >
      {CONTEXTUAL_SKELETON_BLOCKS.map((block) => (
        <div
          className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card"
          key={block}
        >
          <Skeleton className="h-4 w-32" />
          <div className="flex items-start gap-3">
            <Skeleton className="h-20 w-14 shrink-0 rounded-md" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          <Skeleton className="h-9 w-full rounded-md" />
        </div>
      ))}
    </div>
  );
}
