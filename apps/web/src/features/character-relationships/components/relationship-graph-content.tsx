"use client";

import type { CharacterGraphLayoutView, CharacterGraphView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import type { ContentBase, EmptyReason } from "@/lib/content-state";

import { EmptyState } from "@/components/empty-state";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Skeleton } from "@/components/ui/skeleton";
import { assertNever } from "@/lib/assert-never";
import { resolveContentState, toContentRequest } from "@/lib/content-state";

import type { useRelationshipGraph } from "../api/use-relationship-graph";
import type { useRelationshipGraphLayout } from "../api/use-relationship-graph-layout";
import type { RelationshipGraphCameraScopeProps } from "./relationship-graph-camera-scope";

import { RelationshipGraphCameraScope } from "./relationship-graph-camera-scope";
import { RelationshipsErrorState } from "./relationships-error-state";

const GRAPH_FRAME =
  "relative h-120 w-full overflow-hidden rounded-xl border border-border bg-card sm:h-144";

type ContentViewInput = Pick<RelationshipGraphContentProps, "graph" | "layout"> & {
  base: ContentBase;
};

type RelationshipGraphContentBodyProps = Omit<
  RelationshipGraphContentProps,
  "hasFilters" | "layout"
> & {
  view: RelationshipGraphContentView;
};

type RelationshipGraphContentProps = {
  canvas: RelationshipGraphCameraScopeProps["canvas"];
  canvasKey: string;
  criteriaKey: string;
  graph: ReturnType<typeof useRelationshipGraph>;
  hasFilters: boolean;
  layout: ReturnType<typeof useRelationshipGraphLayout>["layout"];
  onClearFilters: () => void;
  preview: ReactNode;
};

type RelationshipGraphContentView =
  | { graph: CharacterGraphView; kind: "ready"; savedLayout: Nullable<CharacterGraphLayoutView> }
  | { kind: "empty" }
  | { kind: "error" }
  | { kind: "filteredEmpty" }
  | { kind: "loading" };

export function RelationshipGraphContent({
  hasFilters,
  layout,
  ...body
}: RelationshipGraphContentProps) {
  const { graph } = body;
  const state = resolveContentState({
    base: "unknown",
    criteria: { hasFilters, hasSearch: false },
    loadedCount: graph.data?.edges.length,
    request: toContentRequest(graph),
  });

  return (
    <>
      <RefetchErrorBanner
        state={
          state.activity.refetchFailed
            ? {
                isRetrying: state.activity.update === "refreshing",
                onRetry: () => void graph.refetch(),
              }
            : null
        }
      />
      <RelationshipGraphContentBody
        {...body}
        view={toContentView({ base: state.base, graph, layout })}
      />
    </>
  );
}

function RelationshipGraphContentBody({
  canvas,
  canvasKey,
  criteriaKey,
  graph,
  onClearFilters,
  preview,
  view,
}: RelationshipGraphContentBodyProps) {
  const t = useTranslations("relationships.graph");

  switch (view.kind) {
    case "empty":
      return (
        <EmptyState
          place="section"
          state={{
            desc: t("empty.description"),
            illu: "character-relationships/person-guided-start",
            title: t("empty.title"),
          }}
        />
      );
    case "error":
      return (
        <RelationshipsErrorState
          description={t("error.description")}
          onRetry={() => void graph.refetch()}
          retryLabel={t("error.retry")}
          title={t("error.title")}
        />
      );
    case "filteredEmpty":
      return (
        <EmptyState
          onPrimary={onClearFilters}
          place="section"
          state={{
            desc: t("filteredEmpty.description"),
            illu: "empty-search",
            primary: { icon: "x", label: t("filteredEmpty.reset") },
            title: t("filteredEmpty.title"),
          }}
        />
      );
    case "loading":
      return (
        <div aria-busy className={GRAPH_FRAME} role="status">
          <Skeleton className="size-full rounded-none" />
          <span className="sr-only">{t("loading")}</span>
        </div>
      );
    case "ready":
      return (
        <div aria-label={t("canvasLabel")} className={GRAPH_FRAME} role="group">
          <RelationshipGraphCameraScope
            canvas={canvas}
            graph={view.graph}
            key={`${view.graph.clusterBy ?? ""}:${canvasKey}`}
            savedLayout={view.savedLayout}
            shownCriteriaKey={graph.isPlaceholderData ? null : criteriaKey}
          />
          {preview}
        </div>
      );
    default:
      return assertNever(view);
  }
}

function toContentView({ base, graph, layout }: ContentViewInput): RelationshipGraphContentView {
  switch (base.kind) {
    case "empty":
      if (layout.isPending) return { kind: "loading" };
      return { kind: toEmptyKind(base.reason) };
    case "error":
    case "restricted":
    case "unavailable":
      return { kind: "error" };
    case "loading":
      return { kind: "loading" };
    case "ready":
      if (graph.data === undefined || layout.isPending) return { kind: "loading" };
      return { graph: graph.data, kind: "ready", savedLayout: layout.data ?? null };
    default:
      return assertNever(base);
  }
}

function toEmptyKind(reason: EmptyReason): "empty" | "filteredEmpty" {
  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return "filteredEmpty";
    case "contextual":
    case "initial":
    case "neutral":
      return "empty";
    default:
      return assertNever(reason);
  }
}
