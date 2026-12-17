"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import type {
  CollectionResultCounts,
  CollectionResultsLabels,
} from "@/components/catalog/collection-results-status";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";

export type RelationshipListResults = {
  counts: CollectionResultCounts;
  status: CollectionResultsStatusKind;
} & ({ relationshipCount?: number; unit: "characters" } | { unit: "relationships" });

type RelationshipListResultsStatusProps = {
  action?: ReactNode;
  hasCriteria: boolean;
  results: RelationshipListResults;
  searchHint: Nullable<string>;
};

export function RelationshipListResultsStatus({
  action,
  hasCriteria,
  results,
  searchHint,
}: RelationshipListResultsStatusProps) {
  const t = useTranslations("relationships.results");
  const tList = useTranslations("relationships.list");
  const relationshipCount = results.unit === "characters" ? results.relationshipCount : undefined;
  const isCountSettled =
    results.status !== "loading" && results.status !== "paused" && results.status !== "updating";
  const relationshipCountText =
    relationshipCount === undefined || relationshipCount === 0 || !isCountSettled
      ? null
      : tList("count", { count: relationshipCount });
  const labels: CollectionResultsLabels =
    results.unit === "characters"
      ? {
          found: (count) => t("characters.found", { count }),
          foundPartial: ({ loaded, total }) => t("characters.foundPartial", { loaded, total }),
          partial: ({ loaded, total }) => t("characters.partial", { loaded, total }),
          total: (count) => t("characters.total", { count }),
        }
      : {
          found: (count) => t("relationships.found", { count }),
          foundPartial: ({ loaded, total }) => t("relationships.foundPartial", { loaded, total }),
          partial: ({ loaded, total }) => t("relationships.partial", { loaded, total }),
          total: (count) => tList("count", { count }),
        };

  return (
    <CollectionResultsStatus
      action={action}
      counts={results.counts}
      hasCriteria={hasCriteria}
      labels={labels}
      secondaryStatus={
        <>
          {relationshipCountText === null ? null : (
            <>
              <span aria-hidden>·</span>
              <span>{relationshipCountText}</span>
            </>
          )}
          {searchHint === null ? null : <span>{searchHint}</span>}
        </>
      }
      status={results.status}
    />
  );
}
