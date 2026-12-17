"use client";

import { useTranslations } from "next-intl";

import type { CompletedReadsSubset } from "../../api/use-completed-reads-subset";

import { useCompletedReadsSubset } from "../../api/use-completed-reads-subset";
import { detailsListState } from "../../model/details-list-state";
import { CompletedReadsList } from "./completed-reads-list";
import { DetailsError, DetailsLoading, DetailsRefetchError } from "./details-states";

export function StatisticsSubsetDetails({ filter, period }: CompletedReadsSubset) {
  const t = useTranslations("statistics.details.subset");
  const query = useCompletedReadsSubset({ filter, period });
  const { activity, base } = detailsListState(query);
  const retry = () => void query.refetch();

  if (base.kind === "error") return <DetailsError onRetry={retry} title={t("error")} />;
  if (query.data === undefined) return <DetailsLoading label={t("loading")} shape="reads" />;

  return (
    <div className="flex flex-col gap-2">
      <DetailsRefetchError activity={activity} onRetry={retry} />
      <CompletedReadsList
        emptyTitle={t("empty")}
        onLoadMore={() => {
          if (activity.canLoadMore) void query.fetchNextPage();
        }}
        pages={query.data.pages}
        pagination={activity.pagination}
      />
    </div>
  );
}
