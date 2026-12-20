"use client";

import type { Nullable, TagCatalogListItem, TagDeletionPreviewView } from "@app/shared";

import { TAG_ERROR_CODES } from "@app/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import type { ConfirmationPhase } from "@/components/destructive-confirmation";
import type { FeedbackSession } from "@/lib/recovery-feedback";

import { DestructiveConfirmation } from "@/components/destructive-confirmation";
import { classifyMutationError } from "@/lib/api-errors";
import { assertNever } from "@/lib/assert-never";
import {
  captureFeedbackSession,
  isFeedbackSessionCurrent,
  showUnknownOutcome,
} from "@/lib/recovery-feedback";

import { useDeleteTag } from "../api/use-delete-tag";
import { useTagDeletionPreview } from "../api/use-tag-deletion-preview";

type DeleteTagDialogProps = {
  onCloseAutoFocus: (event: Event) => void;
  onDeleted: () => void;
  onOpenChange: (open: boolean) => void;
  tag: Nullable<TagCatalogListItem>;
};

type SubmitState = { kind: "failed" } | { kind: "idle" } | { kind: "impactChanged" };

const IDLE: SubmitState = { kind: "idle" };

export function DeleteTagDialog({
  onCloseAutoFocus,
  onDeleted,
  onOpenChange,
  tag,
}: DeleteTagDialogProps) {
  const t = useTranslations("tags.deleteDialog");
  const tCommon = useTranslations("common");
  const tagId = tag?.id ?? "";
  const preview = useTagDeletionPreview({ enabled: tag !== null, tagId });
  const deleteTag = useDeleteTag();
  const [submitState, setSubmitState] = useState<SubmitState>(IDLE);
  const previewLoading = preview.isFetching || preview.isPending;

  function currentPhase(): ConfirmationPhase {
    if (deleteTag.isPending) return { kind: "pending" };
    if (previewLoading) return { kind: "preview-loading" };
    if (preview.isError) {
      return { kind: "preview-error", onRetryPreview: () => void preview.refetch() };
    }
    switch (submitState.kind) {
      case "failed":
        return { kind: "error", message: t("failed") };
      case "idle":
        return { kind: "ready" };
      case "impactChanged":
        return { kind: "error", message: t("impactChanged") };
      default:
        return assertNever(submitState);
    }
  }

  function changeOpen(next: boolean) {
    if (!next) setSubmitState(IDLE);
    onOpenChange(next);
  }

  function settleFailure({ error, session }: { error: unknown; session: FeedbackSession }) {
    if (!isFeedbackSessionCurrent(session)) {
      changeOpen(false);
      return;
    }
    const failure = classifyMutationError(error);
    if (failure.kind === "unknown") {
      changeOpen(false);
      showUnknownOutcome({
        description: tCommon("outcome.unknownDescription"),
        session,
        title: tCommon("outcome.unknownTitle"),
      });
      return;
    }
    if (failure.error.code === TAG_ERROR_CODES.impactChanged) {
      setSubmitState({ kind: "impactChanged" });
      return;
    }
    setSubmitState({ kind: "failed" });
  }

  async function confirmDelete() {
    const consented = preview.data;
    if (consented === undefined || tag === null) return;
    const session = captureFeedbackSession();
    setSubmitState(IDLE);
    const deleted = await deleteTag
      .mutateAsync({ expectedImpact: consented.expectedImpact, tagId: tag.id })
      .then(() => true)
      .catch((error: unknown) => {
        settleFailure({ error, session });
        return false;
      });
    if (!deleted) return;
    if (!isFeedbackSessionCurrent(session)) {
      changeOpen(false);
      return;
    }
    toast.success(t("success"));
    onDeleted();
    changeOpen(false);
  }

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirm")}
      description={t("scope", { name: tag?.name ?? "" })}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={confirmDelete}
      onOpenChange={changeOpen}
      open={tag !== null}
      pendingLabel={tCommon("pending.deleting")}
      phase={currentPhase()}
      size="impact"
      title={t("confirmTitle")}
    >
      {previewLoading || preview.data === undefined ? null : (
        <TagDeletionImpact preview={preview.data} />
      )}
    </DestructiveConfirmation>
  );
}

function TagDeletionImpact({ preview }: { preview: TagDeletionPreviewView }) {
  const t = useTranslations("tags.deleteDialog");
  const hasLinks = preview.bookLinksCount > 0 || preview.characterLinksCount > 0;

  return (
    <ul className="flex flex-col gap-1.5 rounded-lg bg-secondary/50 px-3 py-2.5 text-sm text-muted-foreground">
      {hasLinks ? null : <li>{t("noLinks")}</li>}
      {preview.bookLinksCount > 0 ? (
        <li className="text-foreground">{t("bookLinks", { count: preview.bookLinksCount })}</li>
      ) : null}
      {preview.characterLinksCount > 0 ? (
        <li className="text-foreground">
          {t("characterLinks", { count: preview.characterLinksCount })}
        </li>
      ) : null}
      <li>{t("hiddenScope")}</li>
      <li>{t("booksRemain")}</li>
      <li>{t("charactersRemain")}</li>
      <li className="font-medium text-foreground">{t("irreversible")}</li>
    </ul>
  );
}
