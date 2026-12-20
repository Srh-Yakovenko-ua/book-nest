"use client";

import type { CharacterDeletionPreview } from "@app/shared";

import { CHARACTER_ERROR_CODES } from "@app/shared";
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

import { useDeletionPreview } from "../api/use-deletion-preview";
import { useDeleteCharacterWithUndo } from "../model/use-delete-character-with-undo";

const DELETION_IMPACT_ROWS = [
  { key: "appearanceCount", label: "appearances" },
  { key: "factCount", label: "facts" },
  { key: "roleCount", label: "roles" },
  { key: "aliasCount", label: "aliases" },
  { key: "tagCount", label: "tags" },
  { key: "formCount", label: "forms" },
  { key: "groupCount", label: "groups" },
  { key: "relationshipCount", label: "relationships" },
  { key: "relationshipBookStateCount", label: "relationshipBookStates" },
  { key: "theoryCount", label: "theories" },
] as const satisfies readonly { key: keyof CharacterDeletionPreview; label: string }[];

type SubmitState = { kind: "failed" } | { kind: "idle" } | { kind: "impactChanged" };

const IDLE: SubmitState = { kind: "idle" };

type DeleteCharacterDialogProps = {
  characterId: string;
  characterName: string;
  onCloseAutoFocus?: (event: Event) => void;
  onDeleted: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
};

export function DeleteCharacterDialog({
  characterId,
  characterName,
  onCloseAutoFocus,
  onDeleted,
  onOpenChange,
  open,
}: DeleteCharacterDialogProps) {
  const t = useTranslations("characters.delete");
  const tToast = useTranslations("characters.toast");
  const tCommon = useTranslations("common");
  const preview = useDeletionPreview({ characterId, enabled: open });
  const deleteCharacter = useDeleteCharacterWithUndo();
  const [submitState, setSubmitState] = useState<SubmitState>(IDLE);
  const previewLoading = preview.isFetching || preview.isPending;

  function currentPhase(): ConfirmationPhase {
    if (deleteCharacter.isPending) return { kind: "pending" };
    if (previewLoading) return { kind: "preview-loading" };
    if (preview.isError) {
      return { kind: "preview-error", onRetryPreview: () => void preview.refetch() };
    }
    switch (submitState.kind) {
      case "failed":
        return { kind: "error", message: tToast("deleteError") };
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
    if (failure.error.code === CHARACTER_ERROR_CODES.notFound) {
      finishDeletedElsewhere();
      return;
    }
    if (failure.error.code === CHARACTER_ERROR_CODES.impactChanged) {
      setSubmitState({ kind: "impactChanged" });
      return;
    }
    setSubmitState({ kind: "failed" });
  }

  function finishDeletedElsewhere() {
    toast.warning(tToast("deletedElsewhere"));
    onDeleted();
    changeOpen(false);
  }

  async function confirmDelete() {
    const consented = preview.data;
    if (consented === undefined) return;
    const session = captureFeedbackSession();
    setSubmitState(IDLE);
    await deleteCharacter
      .deleteWithUndo({
        characterId,
        expectedImpact: consented.expectedImpact,
        name: characterName,
        onDeleted,
      })
      .then(
        () => changeOpen(false),
        (error: unknown) => settleFailure({ error, session }),
      );
  }

  return (
    <DestructiveConfirmation
      confirmLabel={t("confirmAction")}
      description={t("scope", { name: characterName })}
      onCloseAutoFocus={onCloseAutoFocus}
      onConfirm={confirmDelete}
      onOpenChange={changeOpen}
      open={open}
      pendingLabel={tCommon("pending.deleting")}
      phase={currentPhase()}
      size="impact"
      title={t("confirmTitle")}
    >
      {previewLoading || preview.data === undefined ? null : (
        <CharacterDeletionImpact preview={preview.data} />
      )}
    </DestructiveConfirmation>
  );
}

function CharacterDeletionImpact({ preview }: { preview: CharacterDeletionPreview }) {
  const t = useTranslations("characters.delete");
  const rows = DELETION_IMPACT_ROWS.filter((row) => preview[row.key] > 0);

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-col gap-2 rounded-lg bg-secondary/50 px-3 py-2.5">
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {t("unavailableIntro")}
        </span>
        {rows.length === 0 ? (
          <p className="text-foreground">{t("noRelatedData")}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-foreground">
            {rows.map((row) => (
              <li className="wrap-break-word" key={row.key}>
                {t(row.label, { count: preview[row.key] })}
              </li>
            ))}
          </ul>
        )}
        <p className="text-muted-foreground">{t("hiddenScope")}</p>
      </div>
      {preview.unlinkedNoteCount > 0 ? (
        <p className="text-foreground">{t("notesKept", { count: preview.unlinkedNoteCount })}</p>
      ) : null}
      <p className="text-muted-foreground">{t("trashNote")}</p>
    </div>
  );
}
