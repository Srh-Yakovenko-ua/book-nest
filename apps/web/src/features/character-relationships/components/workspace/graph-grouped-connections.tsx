"use client";

import type { Nullable } from "@app/shared";

import { Info, Search, SearchX, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type RefObject, useEffect, useId, useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import type { GraphNeighborGroupId } from "../../model/workspace/graph-neighbor-group-config";
import type { GraphNeighborGroupsSnapshot } from "../../model/workspace/graph-neighbor-group-state";
import type {
  GraphNeighborGroup,
  GraphNeighborGroupMember,
} from "../../model/workspace/graph-neighbor-groups";
import type { GraphNeighborRowActivation } from "../../model/workspace/graph-panel-list-memory";
import type { GraphNeighborRowView } from "./graph-neighbor-row";

import { GENEALOGY_SEARCH } from "../../model/workspace/graph-genealogy-navigation";
import {
  countGraphNeighborMembers,
  filterGraphNeighborGroups,
  isGraphNeighborSearchActive,
} from "../../model/workspace/graph-neighbor-group-state";
import { GraphConnectionGroup } from "./graph-connection-group";
import { focusGraphNeighborFallback, readGraphNeighborScrollTop } from "./graph-neighbor-focus";
import { GraphNeighborRow } from "./graph-neighbor-row";
import { useGraphNeighborGroupsState } from "./use-graph-neighbor-groups-state";

export type GraphGroupedConnectionsEmpty = "noConnections" | "unavailable";

export type GraphGroupedConnectionsMemory = Pick<
  GraphGroupedConnectionsProps<unknown>,
  "initialSnapshot" | "listRef" | "onRowActivate" | "selectedOtherId"
>;

export type GraphGroupedConnectionsProps<Item> = {
  characterCount: Nullable<number>;
  emptyReason: GraphGroupedConnectionsEmpty;
  groups: readonly GraphNeighborGroup<Item>[];
  initialSnapshot?: GraphNeighborGroupsSnapshot;
  listRef?: RefObject<Nullable<HTMLElement>>;
  onRowActivate?: (activation: GraphNeighborRowActivation) => void;
  onSnapshotChange?: (snapshot: GraphNeighborGroupsSnapshot) => void;
  rowOf: (member: GraphNeighborGroupMember<Item>) => GraphNeighborRowView;
  scope: GraphGroupedConnectionsScope;
  selectedOtherId?: Nullable<string>;
};

export type GraphGroupedConnectionsScope = "direct" | "family";

type GroupedRow = {
  key: string;
  otherId: string;
  view: GraphNeighborRowView;
};

export function GraphGroupedConnections<Item>({
  characterCount,
  emptyReason,
  groups,
  initialSnapshot,
  listRef,
  onRowActivate,
  onSnapshotChange,
  rowOf,
  scope,
  selectedOtherId = null,
}: GraphGroupedConnectionsProps<Item>) {
  const t = useTranslations("relationships.workspace.neighborGroups");
  const titleId = useId();
  const groupsId = useId();
  const inputRef = useRef<Nullable<HTMLInputElement>>(null);
  const sectionRef = useRef<Nullable<HTMLElement>>(null);
  const focusedRef = useRef<Nullable<HTMLElement>>(null);
  const state = useGraphNeighborGroupsState({ groups, initialSnapshot, onSnapshotChange });

  useEffect(() => {
    const focused = focusedRef.current;
    const list = sectionRef.current;
    if (focused === null || list === null || focused.isConnected) return;
    focusedRef.current = null;
    const { activeElement } = document;
    if (activeElement !== null && activeElement !== document.body) return;
    focusGraphNeighborFallback({
      groupId: focused.dataset.neighborGroup ?? focused.dataset.neighborTrigger ?? null,
      list,
    });
  });
  const { snapshot } = state;
  const groupLabelOf = (groupId: GraphNeighborGroupId) => t(`groups.${groupId}`);
  const rowGroups = groups.map((group) => ({
    id: group.id,
    members: group.members.map((member): GroupedRow => ({
      key: member.key,
      otherId: member.otherId,
      view: rowOf(member),
    })),
  }));
  const searchFor = (query: string) =>
    filterGraphNeighborGroups({
      groupLabelOf,
      groups: rowGroups,
      query,
      textsOf: ({ view }) => [
        ...view.searchNames,
        ...(view.disambiguation === null ? [] : [view.disambiguation]),
        ...view.chips.map((chip) => chip.label),
      ],
    });
  const isSearching = isGraphNeighborSearchActive(snapshot.query);
  const shownGroups = searchFor(snapshot.query);
  const isAllOpen = groups.every((group) => snapshot.expanded.includes(group.id));

  function changeQuery(query: string) {
    state.setQuery({ matchingIds: searchFor(query).map((group) => group.id), query });
  }

  function clearQuery() {
    changeQuery("");
    inputRef.current?.focus();
  }

  function activate({ groupId, row }: { groupId: GraphNeighborGroupId; row: GroupedRow }) {
    const list = sectionRef.current;
    onRowActivate?.({
      focus: { groupId, rowKey: row.key },
      otherId: row.otherId,
      scrollTop: list === null ? 0 : readGraphNeighborScrollTop(list),
      snapshot,
    });
    row.view.onSelect();
  }

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-2"
      onFocus={(event) => {
        if (event.target instanceof HTMLElement) focusedRef.current = event.target;
      }}
      ref={(element) => {
        sectionRef.current = element;
        if (listRef !== undefined) listRef.current = element;
      }}
    >
      <div className="flex flex-wrap items-baseline gap-x-2">
        <div className="flex items-center gap-1">
          <h3
            className="font-heading text-base font-semibold text-ink"
            data-neighbor-heading
            id={titleId}
            tabIndex={-1}
          >
            {t(`titles.${scope}`)}
          </h3>
          {groups.length === 0 ? null : (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  aria-label={t("overlapHintLabel")}
                  className="relative rounded-full text-muted-foreground after:absolute after:-inset-2.5 after:rounded-full hover:text-foreground"
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                >
                  <Info aria-hidden className="size-3.5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                aria-label={t("overlapHintLabel")}
                className="w-64 text-sm"
              >
                {t("overlapHint")}
              </PopoverContent>
            </Popover>
          )}
        </div>
        {characterCount === null ? null : (
          <span className="text-xs text-muted-foreground tabular-nums">
            {t("characterCount", { count: characterCount })}
          </span>
        )}
      </div>
      {groups.length === 0 ? (
        <EmptyConnections reason={emptyReason} />
      ) : (
        <>
          <InputGroup className="h-9 w-full rounded-full">
            <InputGroupAddon>
              <Search aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              aria-controls={groupsId}
              aria-label={t(`placeholder.${scope}`)}
              className="[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
              maxLength={GENEALOGY_SEARCH.maxQueryLength}
              onChange={(event) => changeQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Escape" || snapshot.query === "") return;
                event.preventDefault();
                changeQuery("");
              }}
              placeholder={t(`placeholder.${scope}`)}
              ref={inputRef}
              type="search"
              value={snapshot.query}
            />
            {snapshot.query === "" ? null : (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  aria-label={t("clearSearch")}
                  className="relative after:absolute after:-inset-2.5"
                  onClick={clearQuery}
                  size="icon-xs"
                >
                  <X aria-hidden />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
          <p aria-live="polite" className="sr-only">
            {isSearching ? t("found", { count: countGraphNeighborMembers(shownGroups) }) : ""}
          </p>
          {shownGroups.length === 0 ? null : (
            <div className="flex min-h-7 items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">{t("byType")}</p>
              {isSearching || groups.length < 2 ? null : (
                <Button
                  aria-controls={groupsId}
                  className="relative after:absolute after:-inset-2"
                  onClick={isAllOpen ? state.collapseAll : state.expandAll}
                  size="sm"
                  type="button"
                  variant="link"
                >
                  {isAllOpen ? t("collapseAll") : t("expandAll")}
                </Button>
              )}
            </div>
          )}
          <div className="flex flex-col gap-2" id={groupsId}>
            {shownGroups.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <span className="grid size-11 place-items-center rounded-full bg-muted text-icon">
                  <SearchX aria-hidden className="size-5.5" />
                </span>
                <p className="font-sans text-sm font-semibold text-ink">{t("noMatch.title")}</p>
                <p className="text-xs text-muted-foreground">{t("noMatch.text")}</p>
              </div>
            ) : (
              shownGroups.map((group) => (
                <GraphConnectionGroup
                  count={group.members.length}
                  groupId={group.id}
                  isOpen={snapshot.expanded.includes(group.id)}
                  key={group.id}
                  label={groupLabelOf(group.id)}
                  onOpenChange={(isOpen) => state.setGroupOpen({ groupId: group.id, isOpen })}
                >
                  {group.members.map((row) => (
                    <li key={row.key}>
                      <GraphNeighborRow
                        focusKey={{ groupId: group.id, rowKey: row.key }}
                        view={{
                          ...row.view,
                          isSelected: row.view.isSelected || row.otherId === selectedOtherId,
                          onSelect: () => activate({ groupId: group.id, row }),
                        }}
                      />
                    </li>
                  ))}
                </GraphConnectionGroup>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
}

function EmptyConnections({ reason }: { reason: GraphGroupedConnectionsEmpty }) {
  const t = useTranslations("relationships.workspace.neighborGroups.empty");

  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-muted/40 p-3 text-sm">
      <p className="font-medium text-ink">{t(`${reason}.title`)}</p>
      {reason === "noConnections" ? (
        <p className="text-muted-foreground">{t("noConnections.text")}</p>
      ) : null}
    </div>
  );
}
