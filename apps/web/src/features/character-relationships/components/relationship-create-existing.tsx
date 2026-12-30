"use client";

import type { CharacterRelationshipListItemView, Nullable } from "@app/shared";
import type { RefCallback } from "react";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Spinner } from "@/components/spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { RETRY_FOCUS_RING } from "@/lib/retry-focus-ring";
import { cn } from "@/lib/utils";

import type { RelationshipExistingActionHandler } from "../model/relationship-existing-action";
import type {
  RelationshipCreateExistingBlock,
  RelationshipPairFailureStatus,
} from "../model/use-relationship-create-existing";
import type { RelationshipPairLabel } from "../model/use-relationship-pair-label";

import { toRelationshipExistingActions } from "../model/relationship-existing-action";
import { toRelationshipKinRole } from "../model/relationship-kin-role";
import { isRelationshipPairMatch } from "../model/relationship-pair-match";
import { toRelationshipRoleEdge } from "../model/relationship-pair-presentation";
import { useRelationshipPairLabel } from "../model/use-relationship-pair-label";
import { useRelationshipSideRoles } from "../model/use-relationship-pair-sides";
import { RelationshipExistingActions } from "./relationship-existing-actions";
import { RelationshipSideRoleText } from "./relationship-side-role-text";
import { GRAPH_PERSON_TONES } from "./workspace/graph-person-tones";

const EXISTING_PREVIEW = {
  limit: 3,
} as const;

type ExistingItemProps = ExistingRow & {
  editableBookId: Nullable<string>;
  onOpenExisting: RelationshipExistingActionHandler | undefined;
  participantAId: string;
  selectedBookId: Nullable<string>;
};

type ExistingRecordsBlock = Extract<RelationshipCreateExistingBlock, { kind: "records" }>;

type ExistingRecordsProps = ExistingRecordsBlock & {
  isOpen: boolean;
  onOpenExisting: RelationshipExistingActionHandler | undefined;
};

type ExistingRelationship = CharacterRelationshipListItemView["relationship"];

type ExistingRoleLayout = "mutual" | "none" | "sides";

type ExistingRow = {
  isMatch: boolean;
  item: CharacterRelationshipListItemView;
};

type RelationshipCreateExistingProps = RelationshipCreateExistingBlock & {
  copy?: "existing" | "others";
  onOpenExisting: RelationshipExistingActionHandler | undefined;
  onRetryFocusLost: () => void;
};

export function RelationshipCreateExisting({
  copy = "existing",
  onOpenExisting,
  onRetryFocusLost,
  ...block
}: RelationshipCreateExistingProps) {
  const t = useTranslations(`relationships.editor.${copy}`);
  const tCommon = useTranslations("common");
  const titleId = useId();
  const titleRef = useRef<Nullable<HTMLHeadingElement>>(null);
  const wasRetryFocusedOnRemoval = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const [previousKind, setPreviousKind] = useState(block.kind);
  const [isEmptyAfterFailure, setIsEmptyAfterFailure] = useState(false);
  const [rememberRetryFocusOnRemoval] = useState(
    () => (retryButton: Nullable<HTMLButtonElement>) => () => {
      wasRetryFocusedOnRemoval.current =
        retryButton !== null && retryButton === document.activeElement;
    },
  );

  if (block.kind !== previousKind) {
    setPreviousKind(block.kind);
    setIsEmptyAfterFailure(previousKind === "failed" && block.kind === "empty");
  }

  useEffect(() => {
    if (!wasRetryFocusedOnRemoval.current) return;
    wasRetryFocusedOnRemoval.current = false;
    if (titleRef.current === null) onRetryFocusLost();
    else titleRef.current.focus();
  });

  function toAnnouncement() {
    if (block.kind !== "failed") return isEmptyAfterFailure ? t("none") : "";
    return block.status === "retrying" ? tCommon("loading") : t("error");
  }

  return (
    <>
      <p className="sr-only" role="status">
        {toAnnouncement()}
      </p>
      {block.kind === "failed" || block.kind === "records" ? (
        <Collapsible asChild onOpenChange={setIsOpen} open={isOpen}>
          <section
            aria-labelledby={titleId}
            className="flex min-w-0 flex-col gap-2 border-t border-border pt-3"
          >
            <div
              className={cn(
                "flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1",
                block.kind === "failed" && "sr-only",
              )}
            >
              <h4
                className={cn(
                  "min-w-0 font-sans text-sm font-medium text-foreground",
                  RETRY_FOCUS_RING.onTarget,
                )}
                id={titleId}
                ref={titleRef}
                tabIndex={-1}
              >
                {block.kind === "failed" ? t("title") : t("summary", { count: block.items.length })}
              </h4>
              {block.kind === "records" ? <ExistingToggle isOpen={isOpen} /> : null}
            </div>
            {block.kind === "failed" ? (
              <ExistingPairFailure
                message={t("error")}
                onRetry={block.onRetry}
                retryButtonRef={rememberRetryFocusOnRemoval}
                status={block.status}
              />
            ) : (
              <ExistingRecords {...block} isOpen={isOpen} onOpenExisting={onOpenExisting} />
            )}
          </section>
        </Collapsible>
      ) : null}
    </>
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
  const toPairLabel = useExistingPairLabel(participantAId);
  const toSideRoles = useRelationshipSideRoles();
  const { relationship } = item;
  const [first, second] = toExistingParticipants({ participantAId, relationship });
  const label = toPairLabel(relationship);
  const tone = GRAPH_PERSON_TONES[label.tone];
  const ToneIcon = tone.icon;
  const roleLayout = toExistingRoleLayout({ relationship, tone: label.tone });
  const roles =
    roleLayout === "sides"
      ? toSideRoles({ edge: toRelationshipRoleEdge(relationship), first, second }).flatMap(
          (side) => {
            if (side.role === null) return [];
            const name = side.participantId === first.id ? first.name : second.name;
            return [{ name, participantId: side.participantId, role: side.role }];
          },
        )
      : [];

  return (
    <li className={cn("flex min-w-0 flex-col gap-1 px-2 py-2.5", isMatch && "bg-warning-soft/40")}>
      <div className="flex min-w-0 items-start gap-2">
        <ToneIcon aria-hidden className={cn("mt-0.5 size-4 shrink-0", tone.iconColor)} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          {label.tone === "masked" ? (
            <span className="text-sm text-muted-foreground">{t("card.typeHidden")}</span>
          ) : (
            <span className="max-w-full min-w-0 text-sm font-medium wrap-anywhere text-foreground">
              {label.title}
            </span>
          )}
          {isMatch ? <Badge variant="warning">{t("editor.existing.match")}</Badge> : null}
        </div>
      </div>
      {roleLayout === "mutual" ? (
        <p className="ps-6 text-sm text-muted-foreground">{t("editor.existing.mutual")}</p>
      ) : null}
      {roles.length === 0 ? null : (
        <ul className="grid min-w-0 gap-x-4 gap-y-0.5 ps-6 text-sm text-muted-foreground sm:grid-cols-2">
          {roles.map(({ name, participantId, role }) => (
            <li className="min-w-0" key={participantId}>
              <RelationshipSideRoleText name={name} role={role} />
            </li>
          ))}
        </ul>
      )}
      {isMatch && onOpenExisting !== undefined ? (
        <div className="ps-6 pt-1">
          <RelationshipExistingActions
            actions={toRelationshipExistingActions({ editableBookId, item, selectedBookId })}
            onOpenExisting={onOpenExisting}
          />
        </div>
      ) : null}
    </li>
  );
}

function ExistingPairFailure({
  message,
  onRetry,
  retryButtonRef,
  status,
}: {
  message: string;
  onRetry: () => void;
  retryButtonRef: RefCallback<HTMLButtonElement>;
  status: RelationshipPairFailureStatus;
}) {
  const tCommon = useTranslations("common");
  const isRetrying = status === "retrying";

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <p aria-hidden className="text-sm text-muted-foreground">
        {message}
      </p>
      <Button
        aria-busy={isRetrying || undefined}
        aria-disabled={isRetrying || undefined}
        className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50 max-sm:min-h-11"
        onClick={() => {
          if (isRetrying) return;
          onRetry();
        }}
        ref={retryButtonRef}
        size="card"
        type="button"
        variant="ghost"
      >
        {isRetrying ? <Spinner /> : null}
        {tCommon("retry")}
      </Button>
    </div>
  );
}

function ExistingPreview({
  participantAId,
  rows,
}: {
  participantAId: string;
  rows: readonly ExistingRow[];
}) {
  const t = useTranslations("relationships");
  const toPairLabel = useExistingPairLabel(participantAId);
  const shown = [
    ...rows.filter(({ isMatch }) => isMatch),
    ...rows.filter(({ isMatch }) => !isMatch),
  ].slice(0, EXISTING_PREVIEW.limit);
  const hiddenCount = rows.length - shown.length;

  return (
    <ul className="flex min-w-0 flex-wrap items-center gap-1.5">
      {shown.map(({ isMatch, item: { relationship } }) => {
        const label = toPairLabel(relationship);
        const typeLabel = label.tone === "masked" ? null : label.title;
        return (
          <li className="max-w-full min-w-0" key={relationship.id}>
            <Badge
              className={cn("max-w-full", typeLabel === null && "text-muted-foreground")}
              variant={isMatch ? "warning" : "outline"}
            >
              <span className="min-w-0 truncate">{typeLabel ?? t("card.typeHidden")}</span>
              {isMatch ? <span className="sr-only"> — {t("editor.existing.match")}</span> : null}
            </Badge>
          </li>
        );
      })}
      {hiddenCount > 0 ? (
        <li className="text-xs text-muted-foreground">
          {t("editor.existing.more", { count: hiddenCount })}
        </li>
      ) : null}
    </ul>
  );
}

function ExistingRecords({
  editableBookId,
  identity,
  isOpen,
  items,
  onOpenExisting,
  participantAId,
  selectedBookId,
}: ExistingRecordsProps) {
  const rows = items.map((item) => ({
    isMatch: identity !== null && isRelationshipPairMatch({ edge: item.relationship, identity }),
    item,
  }));

  return (
    <>
      {isOpen ? null : <ExistingPreview participantAId={participantAId} rows={rows} />}
      <CollapsibleContent>
        <ul className="flex min-w-0 flex-col divide-y divide-border/70">
          {rows.map(({ isMatch, item }) => (
            <ExistingItem
              editableBookId={editableBookId}
              isMatch={isMatch}
              item={item}
              key={item.relationship.id}
              onOpenExisting={onOpenExisting}
              participantAId={participantAId}
              selectedBookId={selectedBookId}
            />
          ))}
        </ul>
      </CollapsibleContent>
    </>
  );
}

function ExistingToggle({ isOpen }: { isOpen: boolean }) {
  const t = useTranslations("relationships.editor.existing");

  return (
    <CollapsibleTrigger className="inline-flex cursor-pointer items-center gap-1 rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:min-h-11">
      {isOpen ? t("hideAll") : t("showAll")}
      <UiIcon aria-hidden name={isOpen ? "chevron-up" : "chevron-down"} size={16} />
    </CollapsibleTrigger>
  );
}

function toExistingParticipants({
  participantAId,
  relationship,
}: {
  participantAId: string;
  relationship: ExistingRelationship;
}) {
  return relationship.source.id === participantAId
    ? ([relationship.source, relationship.target] as const)
    : ([relationship.target, relationship.source] as const);
}

function toExistingRoleLayout({
  relationship,
  tone,
}: {
  relationship: ExistingRelationship;
  tone: RelationshipPairLabel["tone"];
}): ExistingRoleLayout {
  if (tone === "masked" || relationship.type === null) return "none";
  if (relationship.directionality === "directed") return "sides";
  return toRelationshipKinRole(relationship.type) === null ? "mutual" : "sides";
}

function useExistingPairLabel(
  participantAId: string,
): (relationship: ExistingRelationship) => RelationshipPairLabel {
  const toPairLabel = useRelationshipPairLabel();

  return (relationship) => {
    const [first, second] = toExistingParticipants({ participantAId, relationship });
    return toPairLabel({ edge: toRelationshipRoleEdge(relationship), first, second });
  };
}
