"use client";

import type { Nullable } from "@app/shared";
import type { MouseEvent } from "react";

import { useTranslations } from "next-intl";
import { useId } from "react";

import type { RelationshipCreateSubmitInactive } from "../model/use-relationship-create-submit-gate";

import { RelationshipEditorAction, RelationshipEditorFooter } from "./relationship-editor-shell";

type RelationshipCreateFooterProps = {
  inactive: Nullable<RelationshipCreateSubmitInactive>;
  isSubmitBlocked: boolean;
  isSubmitting: boolean;
  onCancel: () => void;
};

export function RelationshipCreateFooter({
  inactive,
  isSubmitBlocked,
  isSubmitting,
  onCancel,
}: RelationshipCreateFooterProps) {
  const t = useTranslations("relationships.editor.actions");
  const tForm = useTranslations("common.form");
  const incompleteHintId = useId();

  return (
    <RelationshipEditorFooter isBusy={isSubmitting}>
      <RelationshipEditorAction
        disabled={isSubmitting}
        onClick={onCancel}
        type="button"
        variant="secondary"
      >
        {tForm("cancel")}
      </RelationshipEditorAction>
      <RelationshipEditorAction
        aria-describedby={toDescriptionId({ inactive, incompleteHintId })}
        aria-disabled={inactive === null ? undefined : true}
        disabled={isSubmitBlocked || isSubmitting}
        loading={isSubmitting}
        onClick={ignoreRepeatedClick}
        type="submit"
      >
        {t("create")}
      </RelationshipEditorAction>
      {inactive?.kind === "incomplete" ? (
        <span className="sr-only" id={incompleteHintId}>
          {t("incompleteHint")}
        </span>
      ) : null}
    </RelationshipEditorFooter>
  );
}

function ignoreRepeatedClick(event: MouseEvent<HTMLButtonElement>) {
  if (event.detail > 1) event.preventDefault();
}

function toDescriptionId({
  inactive,
  incompleteHintId,
}: {
  inactive: Nullable<RelationshipCreateSubmitInactive>;
  incompleteHintId: string;
}): string | undefined {
  if (inactive === null) return undefined;
  if (inactive.kind === "incomplete") return incompleteHintId;
  return inactive.reasonId ?? undefined;
}
