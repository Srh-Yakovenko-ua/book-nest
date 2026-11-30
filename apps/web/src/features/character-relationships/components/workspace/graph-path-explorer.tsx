"use client";

import type {
  CharacterGraphEdgeView,
  CharacterGraphNodeView,
  CharacterRelationshipPathView,
  Nullable,
} from "@app/shared";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowDownUp, CircleCheck, PencilLine, Route } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import type { GraphReaderKey } from "../../model/workspace/graph-workspace-request";
import type { GraphWorkspaceState } from "../../model/workspace/use-graph-workspace-state";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { relationshipKeys } from "../../api/relationship-keys";
import {
  type GraphWorkspaceEndpoint,
  useGraphWorkspaceEndpoint,
  useGraphWorkspacePath,
} from "../../api/use-graph-workspace-queries";
import { toGraphWorkspacePathRequest } from "../../model/workspace/graph-workspace-request";
import { RelationshipParticipantPicker } from "../relationship-participant-picker";
import { GraphActiveFilters } from "./graph-active-filters";
import { GraphCharacterDetails } from "./graph-character-details";
import { GraphConnectionDetails } from "./graph-connection-details";
import { GraphDetailsPanel } from "./graph-details-panel";
import { useGraphEdgeLabel } from "./use-graph-edge-label";

type GraphPathExplorerProps = {
  actions: GraphWorkspaceState["actions"];
  bookId: string;
  params: GraphWorkspaceParams;
  reader: GraphReaderKey;
  relationshipActions: RelationshipActions;
  widthClass: WorkspaceWidthClass;
};

type PathPair = { from: string; to: string };

type PathSelection =
  | null
  | { edge: CharacterGraphEdgeView; kind: "step" }
  | { kind: "character"; node: CharacterGraphNodeView };

type PathStatus =
  | { kind: "error" }
  | { kind: "found"; path: CharacterRelationshipPathView }
  | { kind: "idle" }
  | { kind: "limited" }
  | { kind: "loading" }
  | { kind: "notFound" }
  | { kind: "ready" }
  | { kind: "same" }
  | { kind: "unavailable" }
  | { kind: "unknown" };

const PATH_EXPLORER = {
  endpointFields: [
    { id: "graph-path-from", key: "from" },
    { id: "graph-path-to", key: "to" },
  ],
  statusId: "graph-path-status",
  titleId: "graph-path-title",
} as const;

export function GraphPathExplorer({
  actions,
  bookId,
  params,
  reader,
  relationshipActions,
  widthClass,
}: GraphPathExplorerProps) {
  const t = useTranslations("relationships.workspace.path");
  const queryClient = useQueryClient();
  const toLabel = useGraphEdgeLabel();
  const toDirection = usePathDirectionText();
  const [selection, setSelection] = useState<PathSelection>(null);
  const lastTrigger = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstEmptyField = useRef(
    PATH_EXPLORER.endpointFields.find((field) => params[field.key] === null),
  );
  const isNetwork = params.view === "network";
  const [submitted, setSubmitted] = useState<Nullable<PathPair>>(() =>
    params.from === null || params.to === null ? null : { from: params.from, to: params.to },
  );
  const isSubmitted = !isNetwork || (submitted?.from === params.from && submitted.to === params.to);

  useEffect(() => {
    const field = firstEmptyField.current;
    (field === undefined ? heading.current : document.getElementById(field.id))?.focus();
  }, []);
  const hasSelection = selection !== null;
  const fromEndpoint = useGraphWorkspaceEndpoint({ bookId, characterId: params.from, reader });
  const toEndpoint = useGraphWorkspaceEndpoint({ bookId, characterId: params.to, reader });
  const endpoints = { from: fromEndpoint, to: toEndpoint };
  const bothValid = fromEndpoint.data?.kind === "valid" && toEndpoint.data?.kind === "valid";
  const isPairReady = bothValid && params.from !== params.to;
  const request = bothValid && isSubmitted ? toGraphWorkspacePathRequest(params) : null;
  const path = useGraphWorkspacePath({ bookId, reader, request });
  const status = toPathStatus({ endpoints, isSubmitted, params, path });
  const hasResultActions = isNetwork && isSubmitted && status.kind !== "loading";
  const hasFilters = params.categories.length > 0 || params.types.length > 0;

  useEffect(() => {
    if (!hasSelection) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"][data-state="open"]') !== null) return;
      setSelection(null);
      restoreTriggerFocus(lastTrigger.current);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [hasSelection]);

  function open(next: Exclude<PathSelection, null>) {
    if (selection === null && document.activeElement instanceof HTMLElement) {
      lastTrigger.current = document.activeElement;
    }
    setSelection(next);
  }

  function pickEndpoint(key: "from" | "to", participant: RelationshipParticipant) {
    const endpoint: GraphWorkspaceEndpoint = { kind: "valid", participant };
    queryClient.setQueryData(
      relationshipKeys.workspace({
        bookId,
        reader,
        request: { characterId: participant.id, kind: "endpoint" },
      }),
      endpoint,
    );
    setSelection(null);
    setSubmitted(null);
    actions.setPathEndpoints({
      from: key === "from" ? participant.id : params.from,
      to: key === "to" ? participant.id : params.to,
    });
  }

  function changeEndpoints(endpoints: { from: Nullable<string>; to: Nullable<string> }) {
    setSelection(null);
    setSubmitted(null);
    actions.setPathEndpoints(endpoints);
  }

  function runSearch() {
    if (params.from === null || params.to === null) return;
    setSubmitted({ from: params.from, to: params.to });
  }

  function editEndpoints() {
    setSelection(null);
    setSubmitted(null);
    document.getElementById(PATH_EXPLORER.endpointFields[0].id)?.focus();
  }

  const nodeNames = new Map(
    status.kind === "found" ? status.path.nodes.map((node) => [node.id, node.displayName]) : [],
  );

  return (
    <section aria-labelledby={PATH_EXPLORER.titleId} className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          className="font-heading text-xl font-medium outline-none"
          id={PATH_EXPLORER.titleId}
          ref={heading}
          tabIndex={-1}
        >
          {isNetwork ? t("network.title") : t("title")}
        </h2>
        <Button onClick={actions.closePath} type="button" variant="outline">
          <UiIcon name="arrow-left" size={16} />
          {isNetwork ? t("network.back") : t("back")}
        </Button>
      </div>
      {isNetwork ? (
        <p className="-mt-3 text-sm text-muted-foreground">{t("network.lead")}</p>
      ) : null}
      <div
        className={
          isNetwork
            ? "flex max-w-xl flex-col gap-3"
            : "flex flex-col gap-3 sm:flex-row sm:items-end"
        }
      >
        {PATH_EXPLORER.endpointFields.map((field) => {
          const endpoint = endpoints[field.key].data;
          const otherId = field.key === "from" ? params.to : params.from;
          return (
            <div className="flex min-w-0 flex-1 flex-col gap-1.5" key={field.key}>
              <Label htmlFor={field.id}>
                {isNetwork ? t(`network.${field.key}`) : t(field.key)}
              </Label>
              <RelationshipParticipantPicker
                bookId={bookId}
                excludedIds={otherId === null ? [] : [otherId]}
                id={field.id}
                invalid={endpoint?.kind === "unavailable"}
                onBlur={() => undefined}
                onChange={(participant) => pickEndpoint(field.key, participant)}
                value={endpoint?.kind === "valid" ? endpoint.participant : null}
              />
            </div>
          );
        })}
        <Button
          aria-label={t("swap")}
          className={isNetwork ? "self-center" : undefined}
          disabled={params.from === null && params.to === null}
          onClick={() => changeEndpoints({ from: params.to, to: params.from })}
          size="icon"
          type="button"
          variant="outline"
        >
          {isNetwork ? <ArrowDownUp aria-hidden /> : <UiIcon name="swap" size={16} />}
        </Button>
        {isNetwork ? (
          <Button
            aria-describedby={isPairReady ? undefined : PATH_EXPLORER.statusId}
            disabled={!isPairReady}
            onClick={runSearch}
            type="button"
          >
            <Route aria-hidden />
            {t("network.run")}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">
          {t("context")} {hasFilters ? t("filtered") : null}
        </p>
        {hasFilters ? (
          <GraphActiveFilters
            categories={params.categories}
            filtersTriggerId={PATH_EXPLORER.titleId}
            onChange={actions.setFilters}
            onReset={actions.resetFilters}
            types={params.types}
          />
        ) : null}
      </div>
      <div className="flex gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div aria-live="polite" className="flex flex-col gap-3">
            <PathStatusMessage
              id={PATH_EXPLORER.statusId}
              onClear={() => changeEndpoints({ from: null, to: null })}
              onRetry={() => {
                const failed = [fromEndpoint, toEndpoint].filter((endpoint) => endpoint.isError);
                if (failed.length === 0) {
                  void path.refetch();
                  return;
                }
                for (const endpoint of failed) void endpoint.refetch();
              }}
              status={status}
            />
            {status.kind === "found" && isNetwork ? (
              <div className="flex flex-col gap-0.5">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
                  {t("network.found")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("network.summary", {
                    intermediates: Math.max(0, status.path.nodes.length - 2),
                    steps: status.path.edges.length,
                  })}
                </p>
              </div>
            ) : null}
            {status.kind === "found" && !isNetwork ? (
              <p className="text-sm font-medium">
                {t("found", { count: status.path.edges.length })}
              </p>
            ) : null}
          </div>
          {status.kind === "found" ? (
            <>
              <p className="text-xs text-muted-foreground">{t("stepHint")}</p>
              <ol aria-label={t("sequence")} className="flex flex-col gap-2">
                {status.path.nodes.map((node, index) => {
                  const edge = status.path.edges[index];
                  return (
                    <li className="flex flex-col gap-2" key={node.id}>
                      <PathNodeButton
                        node={node}
                        onOpen={() => open({ kind: "character", node })}
                      />
                      {edge === undefined ? null : (
                        <Button
                          className="ml-6 h-auto max-w-full flex-wrap justify-start gap-2 self-start py-1.5 text-left whitespace-normal"
                          onClick={() => open({ edge, kind: "step" })}
                          type="button"
                          variant="ghost"
                        >
                          <span className="text-xs font-medium text-muted-foreground">
                            {t("step", { index: index + 1 })}
                          </span>
                          <span className="text-sm">{toLabel(edge)}</span>
                          <span className="text-xs text-muted-foreground">
                            {toDirection({ edge, nodeNames })}
                          </span>
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </>
          ) : null}
          {hasResultActions ? (
            <div className="flex flex-wrap gap-2">
              <Button onClick={editEndpoints} type="button" variant="outline">
                <PencilLine aria-hidden />
                {t("network.change")}
              </Button>
              <Button onClick={actions.closePath} type="button" variant="ghost">
                <UiIcon name="arrow-left" size={16} />
                {t("network.back")}
              </Button>
            </div>
          ) : null}
        </div>
        <GraphDetailsPanel
          appearance="default"
          autoFocus
          onClose={() => setSelection(null)}
          onRestoreFocus={() => restoreTriggerFocus(lastTrigger.current)}
          open={selection !== null}
          title={selection?.kind === "character" ? selection.node.displayName : t("stepTitle")}
          widthClass={widthClass === "compact" ? "compact" : "wide"}
        >
          {selection?.kind === "character" ? (
            <GraphCharacterDetails
              bookId={bookId}
              node={selection.node}
              onExplore={() => actions.exploreFromPath(selection.node.id)}
            />
          ) : null}
          {selection?.kind === "step" ? (
            <GraphConnectionDetails
              actions={relationshipActions}
              contentKey={JSON.stringify([bookId, reader])}
              edges={[selection.edge]}
              names={{
                source: nodeNames.get(selection.edge.source) ?? "",
                target: nodeNames.get(selection.edge.target) ?? "",
              }}
              scope={{ bookId, kind: "book" }}
            />
          ) : null}
        </GraphDetailsPanel>
      </div>
    </section>
  );
}

function PathNodeButton({ node, onOpen }: { node: CharacterGraphNodeView; onOpen: () => void }) {
  return (
    <Button
      className="h-auto w-full max-w-sm justify-start gap-3 rounded-xl px-3 py-2"
      onClick={onOpen}
      type="button"
      variant="outline"
    >
      <Avatar size="lg">
        {node.displayMedia === null ? null : (
          <AvatarImage alt="" src={node.displayMedia.urls.thumb} />
        )}
        <AvatarFallback>{node.displayName.trim().charAt(0).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 truncate font-medium">{node.displayName}</span>
    </Button>
  );
}

function PathStatusMessage({
  id,
  onClear,
  onRetry,
  status,
}: {
  id: string;
  onClear: () => void;
  onRetry: () => void;
  status: PathStatus;
}) {
  const t = useTranslations("relationships.workspace.path");
  switch (status.kind) {
    case "error":
      return (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-destructive" id={id}>
            {t("error")}
          </p>
          <Button onClick={onRetry} size="sm" type="button" variant="outline">
            {t("retry")}
          </Button>
        </div>
      );
    case "found":
    case "ready":
      return null;
    case "unavailable":
      return (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-muted-foreground" id={id}>
            {t("unavailable")}
          </p>
          <Button onClick={onClear} size="sm" type="button" variant="outline">
            {t("clear")}
          </Button>
        </div>
      );
    default:
      return (
        <p className="text-sm text-muted-foreground" id={id}>
          {t(status.kind)}
        </p>
      );
  }
}

function restoreTriggerFocus(trigger: HTMLElement | null): void {
  requestAnimationFrame(() => {
    if (trigger !== null && trigger.isConnected) trigger.focus();
  });
}

function toPathStatus({
  endpoints,
  isSubmitted,
  params,
  path,
}: {
  endpoints: Record<"from" | "to", { data: GraphWorkspaceEndpoint | undefined; isError: boolean }>;
  isSubmitted: boolean;
  params: GraphWorkspaceParams;
  path: { data: CharacterRelationshipPathView | undefined; isError: boolean };
}): PathStatus {
  if (params.from === null || params.to === null) return { kind: "idle" };
  if (params.from === params.to) return { kind: "same" };
  if (endpoints.from.isError || endpoints.to.isError) return { kind: "error" };
  const endpointKinds = [endpoints.from.data?.kind, endpoints.to.data?.kind];
  if (endpointKinds.includes("unavailable")) return { kind: "unavailable" };
  if (!isSubmitted) return { kind: "ready" };
  if (endpointKinds.includes(undefined)) return { kind: "loading" };
  if (path.isError) return { kind: "error" };
  if (path.data === undefined) return { kind: "loading" };
  if (path.data.found) return { kind: "found", path: path.data };
  if (path.data.searchLimited === true) return { kind: "limited" };
  return path.data.searchLimited === false ? { kind: "notFound" } : { kind: "unknown" };
}

function usePathDirectionText(): (args: {
  edge: CharacterGraphEdgeView;
  nodeNames: ReadonlyMap<string, string>;
}) => string {
  const t = useTranslations("relationships.workspace.path.direction");
  return ({ edge, nodeNames }) => {
    if (edge.typeHidden || edge.directionality === null) return t("unknown");
    if (edge.directionality === "symmetric") return t("symmetric");
    return t("forward", {
      source: nodeNames.get(edge.source) ?? "",
      target: nodeNames.get(edge.target) ?? "",
    });
  };
}
