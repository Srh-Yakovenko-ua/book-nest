"use client";

import type { CharacterRelationshipListItemView, Nullable } from "@app/shared";
import type { RefCallback } from "react";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import { Spinner } from "@/components/spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { RelationshipExistingActionHandler } from "../model/relationship-existing-action";
import type { RelationshipCreateExistingBlock } from "../model/use-relationship-create-existing";

import { toRelationshipExistingActions } from "../model/relationship-existing-action";
import { isRelationshipPairMatch } from "../model/relationship-pair-match";
import { toRelationshipRoleEdge } from "../model/relationship-pair-presentation";
import { useRelationshipLabels } from "../model/use-relationship-labels";
import { useRelationshipSideRoles } from "../model/use-relationship-pair-sides";
import { RelationshipExistingActions } from "./relationship-existing-actions";
import { RelationshipSideRoleText } from "./relationship-side-role-text";

type ExistingItemProps = {
  editableBookId: Nullable<string>;
  isMatch: boolean;
  item: CharacterRelationshipListItemView;
  onOpenExisting: RelationshipExistingActionHandler | undefined;
  participantAId: string;
  selectedBookId: Nullable<string>;
};

type RelationshipCreateExistingProps = RelationshipCreateExistingBlock & {
  onOpenExisting: RelationshipExistingActionHandler | undefined;
};

export function RelationshipCreateExisting({
  editableBookId,
  identity,
  items,
  onOpenExisting,
  onRetry,
  participantAId,
  selectedBookId,
  status,
}: RelationshipCreateExistingProps) {
  const t = useTranslations("relationships.editor.existing");
  const titleId = useId();
  const titleRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const [handFocusToTitleOnRemoval] = useState(
    () => (retryButton: Nullable<HTMLButtonElement>) => () => {
      if (retryButton !== null && retryButton === document.activeElement) {
        titleRef.current?.focus();
      }
    },
  );

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-2">
      <h3
        className={cn("text-sm font-medium text-foreground", RETRY_FOCUS_RING.onTarget)}
        id={titleId}
        ref={titleRef}
        tabIndex={-1}
      >
        {t("title")}
      </h3>
      {items === undefined ? (
        <ExistingPairStatus
          onRetry={onRetry}
          retryButtonRef={handFocusToTitleOnRemoval}
          status={status}
        />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="flex min-w-0 flex-col gap-2">
          {items.map((item) => (
            <ExistingItem
              editableBookId={editableBookId}
              isMatch={
                identity !== null && isRelationshipPairMatch({ edge: item.relationship, identity })
              }
              item={item}
              key={item.relationship.id}
              onOpenExisting={onOpenExisting}
              participantAId={participantAId}
              selectedBookId={selectedBookId}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function ExistingItem({
  editableBookId,
  isMatch,
  item,
  onOpenExisting,
  participantAId,
  selectedBookId,
}: ExistingItemProps) {
  const t = useTranslations("relationships");
  const labels = useRelationshipLabels();
  const toSideRoles = useRelationshipSideRoles();
  const { relationship } = item;
  const [first, second] =
    relationship.source.id === participantAId
      ? ([relationship.source, relationship.target] as const)
      : ([relationship.target, relationship.source] as const);
  const typeLabel = labels.edgeType(relationship);
  const roles = relationship.typeHidden
    ? []
    : toSideRoles({ edge: toRelationshipRoleEdge(relationship), first, second }).flatMap((side) => {
        if (side.role === null) return [];
        const name = side.participantId === first.id ? first.name : second.name;
        return [{ name, participantId: side.participantId, role: side.role }];
      });

  return (
    <li
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-lg border p-3",
        isMatch ? "border-warning bg-warning-soft/40" : "border-border bg-card",
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {relationship.typeHidden || typeLabel === null ? (
          <span className="text-sm text-muted-foreground">{t("card.typeHidden")}</span>
        ) : (
          <span className="max-w-full min-w-0 text-sm font-medium wrap-anywhere text-foreground">
            {typeLabel}
          </span>
        )}
        {isMatch ? <Badge variant="warning">{t("editor.existing.match")}</Badge> : null}
      </div>
      {roles.length === 0 ? null : (
        <ul className="flex min-w-0 flex-col gap-0.5 text-sm text-foreground">
          {roles.map(({ name, participantId, role }) => (
            <li key={participantId}>
              <RelationshipSideRoleText name={name} role={role} />
            </li>
          ))}
        </ul>
      )}
      {isMatch && onOpenExisting !== undefined ? (
        <RelationshipExistingActions
          actions={toRelationshipExistingActions({ editableBookId, item, selectedBookId })}
          onOpenExisting={onOpenExisting}
        />
      ) : null}
    </li>
  );
}

function ExistingPairStatus({
  onRetry,
  retryButtonRef,
  status,
}: {
  onRetry: () => void;
  retryButtonRef: RefCallback<HTMLButtonElement>;
  status: RelationshipCreateExistingBlock["status"];
}) {
  const t = useTranslations("relationships.editor.existing");
  const tCommon = useTranslations("common");
  const isRetrying = status === "retrying";
  const offersRetry = status === "error" || isRetrying;

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <p className="text-sm text-muted-foreground" role="status">
        {status === "error" ? t("error") : t("loading")}
      </p>
      {offersRetry ? (
        <Button
          aria-busy={isRetrying || undefined}
          aria-disabled={isRetrying || undefined}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50 max-sm:min-h-11"
          onClick={() => {
            if (isRetrying) return;
            onRetry();
          }}
          ref={retryButtonRef}
          type="button"
          variant="ghost"
        >
          {isRetrying ? <Spinner /> : null}
          {tCommon("retry")}
        </Button>
      ) : null}
    </div>
  );
}
