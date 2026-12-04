"use client";

import type { CharacterGraphEdgeView, CharacterGraphNodeView, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import type { RelationshipActions } from "../../model/relationship-adapter";
import type { RelationshipScope } from "../../model/relationship-scope";
import type { GraphPairEdgeSummaryIds } from "./graph-pair-edge-summary";

import { isMaskedGraphEdge } from "../../model/workspace/graph-person-semantics";
import { RelationshipDetailsContent } from "../relationship-details-content";
import { toGraphPairEdgeCardAria, toGraphPairEdgeSummaryIds } from "./graph-pair-edge-summary";
import { GraphPersonPairHeader } from "./graph-person-pair-header";

export type GraphConnectionParticipants = {
  first: CharacterGraphNodeView;
  second: CharacterGraphNodeView;
};

type GraphConnectionCard = { edge: CharacterGraphEdgeView; ids: GraphPairEdgeSummaryIds };

type GraphConnectionDetailsProps = {
  actions: RelationshipActions;
  backAction?: ReactNode;
  contentKey: string;
  edges: readonly CharacterGraphEdgeView[];
  participants: GraphConnectionParticipants;
  renderEdge: (card: GraphConnectionCard) => ReactNode;
  renderNotice?: (shownEdges: readonly CharacterGraphEdgeView[]) => ReactNode;
  scope: RelationshipScope;
};

type ListPosition = { edgeId: string; scrollTop: number };

type PendingFocus = "details" | "list";

type Selection = { contentKey: string; edgeId: string };

const CONNECTION_LAYOUT = {
  backBar: "sticky -top-4 z-10 -mx-4 -mt-4 flex border-b border-border bg-card px-4 py-1.5",
} as const;

const CONNECTION_SELECTORS = {
  back: "[data-graph-panel-back]",
  card: "[data-connection-card]",
  dialog: '[role="dialog"]',
  panelBody: "[data-graph-panel-body]",
} as const;

export function GraphConnectionDetails({
  actions,
  backAction,
  contentKey,
  edges,
  participants,
  renderEdge,
  renderNotice,
  scope,
}: GraphConnectionDetailsProps) {
  const t = useTranslations("relationships.workspace.panel.connection");
  const [selection, setSelection] = useState<Nullable<Selection>>(null);
  const root = useRef<HTMLDivElement>(null);
  const innerBack = useRef<HTMLButtonElement>(null);
  const pairHeader = useRef<HTMLDivElement>(null);
  const listPosition = useRef<Nullable<ListPosition>>(null);
  const pendingFocus = useRef<Nullable<PendingFocus>>(null);
  const cardIdPrefix = useId();

  const selectedEdge =
    selection?.contentKey === contentKey
      ? edges.find((edge) => edge.id === selection.edgeId)
      : undefined;
  if (selection !== null && selectedEdge === undefined) setSelection(null);
  const [single] = edges;
  const activeEdge = edges.length === 1 ? single : selectedEdge;
  const isNested = edges.length > 1 && activeEdge !== undefined;
  const shownEdges = activeEdge === undefined ? edges : [activeEdge];
  const viewKey = toViewKey({ activeEdge, edges, isNested });
  const lastViewKey = useRef(viewKey);

  useEffect(() => {
    if (lastViewKey.current === viewKey) return;
    lastViewKey.current = viewKey;
    const container = root.current;
    if (container === null) return;
    const body = container.closest<HTMLElement>(CONNECTION_SELECTORS.panelBody);
    const pending = pendingFocus.current;
    pendingFocus.current = null;

    if (pending === "details") {
      if (body !== null) body.scrollTop = 0;
      innerBack.current?.focus({ preventScroll: true });
      return;
    }
    if (pending === "list") {
      const position = listPosition.current;
      if (body !== null && position !== null) body.scrollTop = position.scrollTop;
      const openedCard =
        position === null ? null : document.getElementById(`${cardIdPrefix}-${position.edgeId}`);
      const firstCard = container.querySelector<HTMLElement>(CONNECTION_SELECTORS.card);
      (openedCard ?? firstCard)?.focus({ preventScroll: true });
      return;
    }
    if (isFocusLost(container)) focusVisibleTarget({ container, pairHeader: pairHeader.current });
  }, [cardIdPrefix, viewKey]);

  function openEdge(edgeId: string) {
    const body = root.current?.closest<HTMLElement>(CONNECTION_SELECTORS.panelBody);
    listPosition.current = { edgeId, scrollTop: body?.scrollTop ?? 0 };
    pendingFocus.current = "details";
    setSelection({ contentKey, edgeId });
  }

  function backToList() {
    pendingFocus.current = "list";
    setSelection(null);
  }

  function deleteWithFocusReturn(relationshipId: string) {
    const trigger = document.activeElement;
    actions.onDelete?.(relationshipId, {
      onCloseAutoFocus: (event) => {
        const container = root.current;
        if (container === null) return;
        if (isConnectedWithin({ container, element: trigger })) return;
        event.preventDefault();
        focusVisibleTarget({ container, pairHeader: pairHeader.current });
      },
    });
  }

  const detailsActions: RelationshipActions = {
    onDelete: actions.onDelete === undefined ? undefined : deleteWithFocusReturn,
    onEdit: actions.onEdit,
  };
  const backElement = isNested ? (
    <Button
      className="-ml-2 max-w-full shrink-0 self-start group-data-compact/panel:h-11"
      data-graph-panel-back
      onClick={backToList}
      ref={innerBack}
      size="sm"
      type="button"
      variant="ghost"
    >
      <ChevronLeft aria-hidden />
      {t("back")}
    </Button>
  ) : (
    backAction
  );

  return (
    <div className="flex shrink-0 grow flex-col gap-4" ref={root}>
      {backElement === null || backElement === undefined ? null : (
        <div className={CONNECTION_LAYOUT.backBar} data-graph-panel-back-bar>
          {backElement}
        </div>
      )}
      <GraphPersonPairHeader
        edges={shownEdges}
        first={participants.first}
        focusRef={pairHeader}
        second={participants.second}
      />
      {renderNotice?.(shownEdges)}
      {activeEdge === undefined ? (
        <ConnectionEdgeList
          cardIdPrefix={cardIdPrefix}
          edges={edges}
          onOpen={openEdge}
          renderEdge={renderEdge}
        />
      ) : (
        <RelationshipDetailsContent
          actions={detailsActions}
          key={`${contentKey}:${activeEdge.id}`}
          layout="panel"
          participants={participants}
          relationshipId={activeEdge.id}
          scope={scope}
          showSideRoles={isMaskedGraphEdge(activeEdge)}
        />
      )}
    </div>
  );
}

function ConnectionEdgeList({
  cardIdPrefix,
  edges,
  onOpen,
  renderEdge,
}: {
  cardIdPrefix: string;
  edges: readonly CharacterGraphEdgeView[];
  onOpen: (edgeId: string) => void;
  renderEdge: (card: GraphConnectionCard) => ReactNode;
}) {
  const t = useTranslations("relationships.workspace");
  if (edges.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-heading text-base font-semibold text-ink">
          {t("panel.connection.listTitle")}
        </h4>
        <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {t("pair.count", { count: edges.length })}
        </span>
      </div>
      <ul className="flex flex-col gap-2">
        {edges.map((edge) => {
          const cardId = `${cardIdPrefix}-${edge.id}`;
          const ids = toGraphPairEdgeSummaryIds(cardId);
          const aria = toGraphPairEdgeCardAria({ edge, ids });
          return (
            <li key={edge.id}>
              <button
                aria-describedby={aria.describedBy}
                aria-labelledby={aria.labelledBy}
                className="flex w-full cursor-pointer scroll-mt-14 items-start gap-2 rounded-xl border border-border bg-card p-3 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
                data-connection-card
                id={cardId}
                onClick={() => onOpen(edge.id)}
                type="button"
              >
                {renderEdge({ edge, ids })}
                <ChevronRight
                  aria-hidden
                  className="mt-2.5 size-4 shrink-0 text-muted-foreground"
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function focusVisibleTarget({
  container,
  pairHeader,
}: {
  container: HTMLElement;
  pairHeader: Nullable<HTMLElement>;
}) {
  const body = container.closest<HTMLElement>(CONNECTION_SELECTORS.panelBody);
  if (body !== null) body.scrollTop = 0;
  const target =
    container.querySelector<HTMLElement>(CONNECTION_SELECTORS.card) ??
    container.querySelector<HTMLElement>(CONNECTION_SELECTORS.back) ??
    pairHeader;
  target?.focus({ preventScroll: true });
}

function isConnectedWithin({
  container,
  element,
}: {
  container: HTMLElement;
  element: Nullable<Element>;
}): boolean {
  return element !== null && element.isConnected && container.contains(element);
}

function isFocusLost(container: HTMLElement): boolean {
  const { activeElement } = document;
  return (
    activeElement === null ||
    activeElement === document.body ||
    activeElement === container.closest(CONNECTION_SELECTORS.dialog)
  );
}

function toViewKey({
  activeEdge,
  edges,
  isNested,
}: {
  activeEdge: CharacterGraphEdgeView | undefined;
  edges: readonly CharacterGraphEdgeView[];
  isNested: boolean;
}): string {
  if (activeEdge === undefined) return `list:${edges.map((edge) => edge.id).join(" ")}`;
  return `${isNested ? "nested" : "single"}:${activeEdge.id}`;
}
