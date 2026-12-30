"use client";

import type { CharacterRelationshipDetailsView } from "@app/shared";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { infiniteScrollStateOf } from "@/lib/infinite-scroll-state";

import type { RelationshipActions } from "../model/relationship-adapter";
import type { OwnedRelationshipAnchor } from "../model/relationship-owner";

import { useOwnedRelationships } from "../api/use-owned-relationships";
import { toOwnedRelationshipSpoilerSummary } from "../model/relationship-owner";
import { useRelationshipLabels } from "../model/use-relationship-labels";
import { RelationshipActionsMenu } from "./relationship-actions-menu";
import { RelationshipResultsSection } from "./relationship-results-section";
import { RelationshipsErrorState } from "./relationships-error-state";

const OWNER_LIST = {
  detailSeparator: " · ",
  skeletonCount: 3,
  summaryKeys: {
    description: "summaryDescription",
    none: null,
    type: "summaryType",
    typeAndDescription: "summaryTypeAndDescription",
    wholeRelationship: "summaryWholeRelationship",
  },
} as const;

type RelationshipOwnerListProps = {
  actions: RelationshipActions;
  anchor: OwnedRelationshipAnchor;
  onReturn: () => void;
};

export function RelationshipOwnerList({ actions, anchor, onReturn }: RelationshipOwnerListProps) {
  const t = useTranslations("relationships.owner");
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const owned = useOwnedRelationships(anchor);
  const items = owned.data?.pages.flatMap((page) => page.items) ?? [];

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <RelationshipResultsSection ref={sectionRef}>
      <DetailSectionHeader
        actions={
          <Button
            className="max-sm:min-h-11"
            onClick={onReturn}
            size="card"
            type="button"
            variant="secondary"
          >
            <UiIcon name="arrow-left" size={16} />
            {t("return")}
          </Button>
        }
        ref={headingRef}
        title={t("heading")}
      />
      {owned.isPending ? (
        <div aria-busy className="flex flex-col gap-2" role="status">
          <span className="sr-only">{t("loading")}</span>
          {Array.from({ length: OWNER_LIST.skeletonCount }, (_, index) => (
            <Skeleton className="h-16 w-full rounded-xl" key={index} />
          ))}
        </div>
      ) : null}
      {owned.isError && owned.data === undefined ? (
        <RelationshipsErrorState
          description={t("errorDescription")}
          onRetry={() => void owned.refetch()}
          retryLabel={t("retry")}
          title={t("error")}
        />
      ) : null}
      {owned.isSuccess && items.length === 0 ? (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : null}
      {items.length === 0 ? null : (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <OwnerRelationshipRow actions={actions} item={item} key={item.id} />
            ))}
          </ul>
          <InfiniteScrollFooter
            errorLabel={t("loadMoreError")}
            onLoadMore={() => void owned.fetchNextPage()}
            state={infiniteScrollStateOf(owned)}
          />
        </div>
      )}
    </RelationshipResultsSection>
  );
}

function OwnerRelationshipRow({
  actions,
  item,
}: {
  actions: RelationshipActions;
  item: CharacterRelationshipDetailsView;
}) {
  const t = useTranslations("relationships");
  const labels = useRelationshipLabels();
  const participantNames = { source: item.sourceCharacterName, target: item.targetCharacterName };
  const summaryKey = OWNER_LIST.summaryKeys[toOwnedRelationshipSpoilerSummary(item)];
  const details = [
    labels.edgeType(item),
    summaryKey === null ? null : t(`editor.spoilers.${summaryKey}`),
  ].flatMap((detail) => (detail === null ? [] : [detail]));

  return (
    <li className="flex min-w-0 items-start gap-2 rounded-xl border border-border bg-card p-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm font-medium wrap-anywhere text-ink">
          {t("owner.pair", participantNames)}
        </p>
        {details.length === 0 ? null : (
          <p className="text-xs wrap-anywhere text-muted-foreground">
            {details.join(OWNER_LIST.detailSeparator)}
          </p>
        )}
      </div>
      <RelationshipActionsMenu
        actions={actions}
        hasHiddenValues={false}
        participantNames={participantNames}
        relationshipId={item.id}
      />
    </li>
  );
}
