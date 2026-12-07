"use client";

import type { Ref } from "react";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { RelationshipExistingActionHandler } from "../model/relationship-existing-action";
import type { RelationshipCreateDuplicate } from "../model/use-relationship-create-existing";

import { RelationshipExistingActions } from "./relationship-existing-actions";

type RelationshipCreateDuplicateNoticeProps = RelationshipCreateDuplicate & {
  messageId: string;
  onOpenExisting: RelationshipExistingActionHandler | undefined;
  ref: Ref<HTMLDivElement>;
};

export function RelationshipCreateDuplicateNotice({
  actions,
  messageId,
  onOpenExisting,
  ref,
}: RelationshipCreateDuplicateNoticeProps) {
  const t = useTranslations("relationships.editor.existing");
  const titleId = useId();
  const hasActions = onOpenExisting !== undefined && actions.length > 0;

  return (
    <Alert
      aria-describedby={messageId}
      aria-labelledby={titleId}
      className={cn(RETRY_FOCUS_RING.onTarget, "border-error bg-error-soft px-3 py-2.5 text-error")}
      ref={ref}
      role="group"
      tabIndex={-1}
    >
      <UiIcon name="alert-circle" size={16} />
      <div className="col-start-2 flex min-w-0 flex-col gap-1" role="alert">
        <AlertTitle className="text-sm font-semibold wrap-break-word text-foreground" id={titleId}>
          {t("duplicateTitle")}
        </AlertTitle>
        <AlertDescription className="flex min-w-0 flex-col gap-1 wrap-break-word text-foreground">
          <span id={messageId}>{t("duplicateReason")}</span>
          {hasActions ? null : <span>{t("duplicateHint")}</span>}
        </AlertDescription>
      </div>
      {hasActions ? (
        <div className="col-start-2 mt-1.5 min-w-0">
          <RelationshipExistingActions actions={actions} onOpenExisting={onOpenExisting} />
        </div>
      ) : null}
    </Alert>
  );
}
