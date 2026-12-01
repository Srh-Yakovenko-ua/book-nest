"use client";

import type { BookDetailsView, Nullable } from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";
import { PencilLine } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { toCharacterBookContext, useBookCharacterSummary } from "@/features/characters";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { GraphPathPanel } from "../../model/workspace/graph-path-panel";
import type { GraphPathEndpointKey } from "../../model/workspace/graph-path-status";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { GraphPathRouteOpen } from "./graph-path-route";

import { relationshipKeys } from "../../api/relationship-keys";
import {
  type GraphWorkspaceEndpoint,
  useGraphWorkspaceEndpoint,
  useGraphWorkspacePath,
} from "../../api/use-graph-workspace-queries";
import { resolveGraphPathPanel } from "../../model/workspace/graph-path-panel";
import { toGraphPathSearchMode, toGraphPathStatus } from "../../model/workspace/graph-path-status";
import { toGraphWorkspacePathRequest } from "../../model/workspace/graph-workspace-request";
import { GraphPathForm } from "./graph-path-form";
import { GraphPathHeader } from "./graph-path-header";
import { GRAPH_PATH_IDS } from "./graph-path-ids";
import { GraphPathSidePanel } from "./graph-path-panel";
import { GraphPathRoute } from "./graph-path-route";
import { GraphPathStatusMessage } from "./graph-path-status";
import { GraphRelationshipActiveFilters } from "./graph-relationship-active-filters";

type GraphPathExplorerProps = {
  actions: GraphWorkspaceState["actions"];
  book: BookDetailsView;
  isSplit: boolean;
  params: GraphWorkspaceParams;
  reader: GraphReaderKey;
  relationshipActions: RelationshipActions;
};

type PathPair = Record<GraphPathEndpointKey, string>;

const PATH_FIELD_ORDER = ["from", "to"] as const satisfies readonly GraphPathEndpointKey[];

export function GraphPathExplorer({
  actions,
  book,
  isSplit,
  params,
  reader,
  relationshipActions,
}: GraphPathExplorerProps) {
  const t = useTranslations("relationships.workspace.path");
  const bookId = book.id;
  const mode = toGraphPathSearchMode(params.view);
  const queryClient = useQueryClient();
  const [panel, setPanel] = useState<Nullable<GraphPathPanel>>(null);
  const [submitted, setSubmitted] = useState<Nullable<PathPair>>(() =>
    params.from === null || params.to === null ? null : { from: params.from, to: params.to },
  );
  const lastFocused = useRef<Nullable<HTMLElement>>(null);
  const lastTrigger = useRef<Nullable<HTMLElement>>(null);
  const heading = useRef<Nullable<HTMLHeadingElement>>(null);
  const result = useRef<Nullable<HTMLDivElement>>(null);
  const firstEmptyField = useRef(PATH_FIELD_ORDER.find((key) => params[key] === null));

  const isSubmitted =
    mode === "auto" || (submitted?.from === params.from && submitted.to === params.to);
  const fromEndpoint = useGraphWorkspaceEndpoint({ bookId, characterId: params.from, reader });
  const toEndpoint = useGraphWorkspaceEndpoint({ bookId, characterId: params.to, reader });
  const endpoints = { from: fromEndpoint, to: toEndpoint };
  const bothValid = fromEndpoint.data?.kind === "valid" && toEndpoint.data?.kind === "valid";
  const isPairReady = bothValid && params.from !== params.to;
  const request = bothValid && isSubmitted ? toGraphWorkspacePathRequest(params) : null;
  const path = useGraphWorkspacePath({ bookId, reader, request });
  const summary = useBookCharacterSummary(bookId, toCharacterBookContext(book), {
    enabled: params.from === null || params.to === null,
  });
  const isCountConfirmed = summary.isFetchedAfterMount || !summary.isFetching;
  const status = toGraphPathStatus({
    endpoints,
    isSubmitted,
    params,
    path,
    visibleCharacters: isCountConfirmed ? summary.data?.totalVisibleCharacters : undefined,
  });

  const shownPath = status.kind === "found" ? status.path : null;
  const panelContent = resolveGraphPathPanel({ panel, path: shownPath });
  if (panel !== null && panelContent === null) setPanel(null);
  const isPanelOpen = panelContent !== null;
  const isHelpOpen = panelContent?.kind === "help";
  const isTooFew = status.kind === "tooFew";
  const hasFilters = params.categories.length > 0 || params.types.length > 0;
  const hasResultActions = mode === "manual" && isSubmitted && status.kind !== "loading";

  useEffect(() => {
    const key = firstEmptyField.current;
    const field = key === undefined ? null : document.getElementById(GRAPH_PATH_IDS.fields[key]);
    (field ?? heading.current)?.focus();
  }, []);

  useEffect(() => {
    if (isTooFew) recoverLostFocus(heading.current);
  }, [isTooFew]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (lastFocused.current?.isConnected === false) recoverLostFocus(result.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [shownPath, status.kind]);

  useEffect(() => {
    if (!isPanelOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"][data-state="open"]') !== null) return;
      setPanel(null);
      restoreTriggerFocus({ fallback: result.current, trigger: lastTrigger.current });
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isPanelOpen]);

  const openSelection: GraphPathRouteOpen = ({ selection, trigger }) => {
    lastTrigger.current = trigger;
    setPanel(selection);
  };

  function toggleHelp(trigger: HTMLElement) {
    lastTrigger.current = trigger;
    if (!isHelpOpen) {
      setPanel({ kind: "help" });
      return;
    }
    setPanel(null);
    trigger.focus();
  }

  function dropSelection() {
    setPanel((current) => (current?.kind === "help" ? current : null));
  }

  function changeEndpoints(next: Record<GraphPathEndpointKey, Nullable<string>>) {
    dropSelection();
    setSubmitted(null);
    actions.setPathEndpoints(next);
  }

  function pickEndpoint({
    key,
    participant,
  }: {
    key: GraphPathEndpointKey;
    participant: RelationshipParticipant;
  }) {
    const endpoint: GraphWorkspaceEndpoint = { kind: "valid", participant };
    queryClient.setQueryData(
      relationshipKeys.workspace({
        bookId,
        reader,
        request: { characterId: participant.id, kind: "endpoint" },
      }),
      endpoint,
    );
    changeEndpoints({
      from: key === "from" ? participant.id : params.from,
      to: key === "to" ? participant.id : params.to,
    });
  }

  function clearEndpoint(key: GraphPathEndpointKey) {
    changeEndpoints({
      from: key === "from" ? null : params.from,
      to: key === "to" ? null : params.to,
    });
    focusField(key);
  }

  function clearUnavailableEndpoints() {
    const cleared = PATH_FIELD_ORDER.filter((key) => endpoints[key].data?.kind === "unavailable");
    const [firstCleared] = cleared;
    if (firstCleared === undefined) return;
    changeEndpoints({
      from: cleared.includes("from") ? null : params.from,
      to: cleared.includes("to") ? null : params.to,
    });
    focusField(firstCleared);
  }

  function editEndpoints() {
    dropSelection();
    setSubmitted(null);
    focusField("from");
  }

  function refetchFailed() {
    for (const query of [fromEndpoint, toEndpoint, path]) {
      if (query.isError) void query.refetch({ cancelRefetch: false });
    }
  }

  function retrySearch() {
    refetchFailed();
    result.current?.focus();
  }

  function runSearch() {
    if (params.from === null || params.to === null) return;
    setSubmitted({ from: params.from, to: params.to });
    if (status.kind === "endpointError" || status.kind === "error") refetchFailed();
  }

  const sidePanel = (
    <GraphPathSidePanel
      bookId={bookId}
      content={panelContent}
      isSplit={isSplit}
      mode={mode}
      nodes={shownPath?.nodes ?? []}
      onClose={() => setPanel(null)}
      onExplore={actions.exploreFromPath}
      onRestoreFocus={() =>
        restoreTriggerFocus({ fallback: result.current, trigger: lastTrigger.current })
      }
      reader={reader}
      relationshipActions={relationshipActions}
    />
  );

  return (
    <section
      aria-labelledby={GRAPH_PATH_IDS.title}
      className="flex flex-col gap-5"
      onBlur={() => {
        lastFocused.current = null;
      }}
      onFocus={(event) => {
        lastFocused.current = event.target;
      }}
    >
      <GraphPathHeader
        book={book}
        isHelpOpen={isHelpOpen}
        onBack={actions.closePath}
        onHelpToggle={toggleHelp}
        titleRef={heading}
      />
      <div className="flex gap-4">
        <div className="flex max-w-3xl min-w-0 flex-1 flex-col gap-5">
          {isTooFew ? null : (
            <GraphPathForm
              bookId={bookId}
              endpoints={endpoints}
              isPairReady={isPairReady}
              mode={mode}
              onClear={clearEndpoint}
              onPick={pickEndpoint}
              onRun={runSearch}
              onSwap={() => changeEndpoints({ from: params.to, to: params.from })}
              params={params}
              status={status}
            />
          )}
          {hasFilters && !isTooFew ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-muted-foreground">{t("filtered")}</p>
              <GraphRelationshipActiveFilters
                categories={params.categories}
                filtersTriggerId={GRAPH_PATH_IDS.title}
                onChange={actions.setFilters}
                onReset={actions.resetFilters}
                types={params.types}
              />
            </div>
          ) : null}
          <div
            aria-label={t("resultLabel")}
            className="-m-2 flex flex-col gap-4 rounded-xl p-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            ref={result}
            role="group"
            tabIndex={-1}
          >
            <GraphPathStatusMessage
              bookId={bookId}
              onClear={clearUnavailableEndpoints}
              onRetry={retrySearch}
              params={params}
              status={status}
            />
            {status.kind === "found" ? (
              <GraphPathRoute onOpen={openSelection} path={status.path} />
            ) : null}
            {hasResultActions ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  className="h-11 sm:h-8"
                  onClick={editEndpoints}
                  type="button"
                  variant="outline"
                >
                  <PencilLine aria-hidden />
                  {t("result.change")}
                </Button>
                <Button
                  className="h-11 sm:h-8"
                  onClick={actions.closePath}
                  type="button"
                  variant="ghost"
                >
                  <UiIcon name="arrow-left" size={16} />
                  {t("result.back")}
                </Button>
              </div>
            ) : null}
          </div>
        </div>
        {isSplit ? (
          <div className="w-90 shrink-0">
            <div className="graph-path-aside">{sidePanel}</div>
          </div>
        ) : (
          sidePanel
        )}
      </div>
    </section>
  );
}

function focusField(key: GraphPathEndpointKey): void {
  document.getElementById(GRAPH_PATH_IDS.fields[key])?.focus();
}

function recoverLostFocus(target: Nullable<HTMLElement>): void {
  const { activeElement } = document;
  if (activeElement === null || activeElement === document.body) target?.focus();
}

function restoreTriggerFocus({
  fallback,
  trigger,
}: {
  fallback: Nullable<HTMLElement>;
  trigger: Nullable<HTMLElement>;
}): void {
  requestAnimationFrame(() => {
    const target = trigger?.isConnected === true ? trigger : fallback;
    target?.focus();
  });
}
