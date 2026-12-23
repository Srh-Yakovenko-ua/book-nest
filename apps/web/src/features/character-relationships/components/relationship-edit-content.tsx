"use client";

import type { CharacterRelationshipDetailsView } from "@app/shared";
import type { ComponentProps } from "react";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { FormDialogBody } from "@/components/form-dialog-frame";
import { SpoilerEditBoundaryDialog } from "@/components/spoiler-edit-boundary-dialog";
import { Skeleton } from "@/components/ui/skeleton";

import { useRelationshipEditable } from "../api/use-relationship-editable";
import { findRelationshipBookState } from "../model/relationship-form-input";
import { isRelationshipGone } from "../model/relationship-save-error";
import { RelationshipEditForm } from "./relationship-edit-form";
import { RelationshipEditorAction, RelationshipEditorFooter } from "./relationship-editor-shell";
import { RelationshipsErrorState } from "./relationships-error-state";

type BoundaryStep = "asking" | "cancelled" | "passed";

type RelationshipEditContentProps = Omit<
  RelationshipEditFormProps,
  "refetchError" | "relationship"
> & {
  isBoundaryConfirmed: boolean;
  relationshipId: string;
};

type RelationshipEditFormProps = ComponentProps<typeof RelationshipEditForm>;

export function RelationshipEditContent({
  isBoundaryConfirmed,
  relationshipId,
  ...form
}: RelationshipEditContentProps) {
  const t = useTranslations("relationships.editor");
  const tCommon = useTranslations("common");
  const editable = useRelationshipEditable({ relationshipId });

  if (editable.isPending) {
    return (
      <FormDialogBody>
        <div aria-busy className="flex flex-col gap-3" role="status">
          <span className="sr-only">{t("loading")}</span>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      </FormDialogBody>
    );
  }

  if (editable.isLoadingError || (editable.isRefetchError && isRelationshipGone(editable.error))) {
    return (
      <>
        <FormDialogBody>
          {isRelationshipGone(editable.error) ? (
            <div className="flex flex-col gap-1 rounded-xl border border-border bg-card p-6 text-center">
              <p className="text-sm font-medium text-foreground">{t("gone.title")}</p>
              <p className="text-xs text-muted-foreground">{t("gone.description")}</p>
            </div>
          ) : (
            <RelationshipsErrorState
              description={t("loadError.description")}
              onRetry={() => void editable.refetch()}
              retryLabel={t("loadError.retry")}
              title={t("loadError.title")}
            />
          )}
        </FormDialogBody>
        <RelationshipEditorFooter>
          <RelationshipEditorAction onClick={form.onCancel} type="button" variant="secondary">
            {tCommon("close")}
          </RelationshipEditorAction>
        </RelationshipEditorFooter>
      </>
    );
  }

  return (
    <RelationshipBoundedEditForm
      {...form}
      isBoundaryConfirmed={isBoundaryConfirmed}
      refetchError={
        editable.isRefetchError
          ? { isRetrying: editable.isRefetching, onRetry: () => void editable.refetch() }
          : null
      }
      relationship={editable.data}
    />
  );
}

function hasSavedPresetState({
  presetBookId,
  relationship,
}: {
  presetBookId: string | undefined;
  relationship: CharacterRelationshipDetailsView;
}): boolean {
  return findRelationshipBookState({ bookId: presetBookId ?? null, relationship }) !== null;
}

function RelationshipBoundedEditForm({
  isBoundaryConfirmed,
  ...form
}: RelationshipEditFormProps & { isBoundaryConfirmed: boolean }) {
  const { onCancel, presetBookId, relationship } = form;
  const [step, setStep] = useState<BoundaryStep>(() =>
    !isBoundaryConfirmed && hasSavedPresetState({ presetBookId, relationship })
      ? "asking"
      : "passed",
  );
  const isConfirmedRef = useRef(false);

  if (step === "passed") return <RelationshipEditForm {...form} />;

  return (
    <SpoilerEditBoundaryDialog
      onCloseAutoFocus={(event) => event.preventDefault()}
      onConfirm={() => {
        isConfirmedRef.current = true;
        setStep("passed");
      }}
      onOpenChange={(open) => {
        if (open || isConfirmedRef.current) return;
        setStep("cancelled");
        onCancel();
      }}
      open={step === "asking"}
    />
  );
}
