"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { cn } from "@/lib/utils";

import type { GraphNetworkListSnapshot } from "../../model/workspace/graph-network-panel-memory";

import { normalizeGenealogyQuery } from "../../model/workspace/graph-genealogy-navigation";
import { readGraphNeighborScrollTop } from "./graph-neighbor-focus";
import { NETWORK_PANEL_STYLES } from "./graph-network-panel-styles";

export type GraphNetworkListControls = "inline" | "stickyBelowTabs";

export type GraphNetworkListRow = { snapshot: () => GraphNetworkListSnapshot };

type GraphNetworkListUnit = "characters" | "groups" | "pairs";

const NETWORK_PANEL_LIST = {
  batch: 40,
  controls: {
    inline: { block: "contents", row: "" },
    stickyBelowTabs: {
      block: "sticky top-8 z-10 -mx-4 flex flex-col gap-1 bg-card px-4 pb-2",
      row: "scroll-mt-28",
    },
  },
  noRow: "",
  preview: 5,
  status: "text-xs text-muted-foreground",
} as const satisfies {
  batch: number;
  controls: Record<GraphNetworkListControls, { block: string; row: string }>;
  noRow: string;
  preview: number;
  status: string;
};

const PANEL_LIST_DOM = {
  control: "button, a",
  panelBody: "[data-graph-panel-body]",
  row: "[data-network-row]",
} as const;

type GraphNetworkPanelListProps<Item> = {
  controls?: GraphNetworkListControls;
  emptyText: string;
  footer?: (snapshotOf: (rowKey: string) => GraphNetworkListSnapshot) => ReactNode;
  initial?: Nullable<GraphNetworkListSnapshot>;
  isPartial?: boolean;
  items: readonly Item[];
  keyOf: (item: Item) => string;
  namesOf: (item: Item) => readonly string[];
  onListChange?: (list: GraphNetworkListSnapshot) => void;
  preview?: Nullable<number>;
  renderItem: (item: Item, row: GraphNetworkListRow) => ReactNode;
  searchLabel?: string;
  title?: string;
  unit: GraphNetworkListUnit;
};

type ListStatus = { isVisible: boolean; text: string };

type PanelListMode = { kind: "all"; limit: number; query: string } | { kind: "preview" };

export function filterByNetworkName<Item>({
  items,
  namesOf,
  query,
}: {
  items: readonly Item[];
  namesOf: (item: Item) => readonly string[];
  query: string;
}): readonly Item[] {
  const needle = normalizeGenealogyQuery(query);
  if (needle.length === 0) return items;
  return items.filter((item) =>
    namesOf(item).some((name) => normalizeGenealogyQuery(name).includes(needle)),
  );
}

export function GraphNetworkPanelList<Item>({
  controls = "inline",
  emptyText,
  footer,
  initial = null,
  isPartial = false,
  items,
  keyOf,
  namesOf,
  onListChange,
  preview = NETWORK_PANEL_LIST.preview,
  renderItem,
  searchLabel,
  title,
  unit,
}: GraphNetworkPanelListProps<Item>) {
  const t = useTranslations("relationships.workspace.networkPanel.list");
  const titleId = useId();
  const itemsId = useId();
  const [mode, setMode] = useState<PanelListMode>(() => toInitialMode({ initial, preview }));
  const [section, setSection] = useState<Nullable<HTMLElement>>(null);
  const itemsRef = useRef<Nullable<HTMLUListElement>>(null);
  const filterRef = useRef<Nullable<HTMLInputElement>>(null);
  const pendingFocus = useRef<Nullable<number>>(null);

  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    itemsRef.current?.children[target]?.querySelector<HTMLElement>(PANEL_LIST_DOM.control)?.focus();
  }, [mode]);

  const firstBatch = toFirstBatch("");
  const canExpand = preview !== null && items.length > preview;
  const matches =
    mode.kind === "all" ? filterByNetworkName({ items, namesOf, query: mode.query }) : items;
  const visible = matches.slice(0, mode.kind === "all" ? mode.limit : (preview ?? 0));
  const nextBatch =
    mode.kind === "all" ? Math.min(NETWORK_PANEL_LIST.batch, matches.length - visible.length) : 0;
  const canSearch =
    items.length > 0 &&
    (preview !== null ||
      items.length > NETWORK_PANEL_LIST.preview ||
      (mode.kind === "all" && mode.query !== ""));
  const filterLabel = searchLabel ?? t("filter");
  const controlsStyle = NETWORK_PANEL_LIST.controls[controls];

  function changeMode(next: PanelListMode) {
    setMode(next);
    onListChange?.(toListSnapshot({ mode: next, rowKey: NETWORK_PANEL_LIST.noRow, section }));
  }

  function showMore() {
    if (mode.kind === "preview") return;
    pendingFocus.current = visible.length;
    changeMode({ ...mode, limit: mode.limit + NETWORK_PANEL_LIST.batch });
  }

  function clearFilter() {
    changeMode(firstBatch);
    filterRef.current?.focus();
  }

  function describeMatches(query: string): ListStatus {
    const total = items.length;
    if (matches.length === 0) return { isVisible: true, text: t("noMatches") };
    if (query === "" && visible.length < total) {
      return { isVisible: true, text: t(`shown.${unit}`, { shown: visible.length, total }) };
    }
    if (query === "") return { isVisible: false, text: t(`total.${unit}`, { total }) };
    if (visible.length < matches.length) {
      return {
        isVisible: true,
        text: t(`foundShown.${unit}`, { matches: matches.length, shown: visible.length, total }),
      };
    }
    return { isVisible: true, text: t(`found.${unit}`, { matches: matches.length, total }) };
  }

  function describeStatus(): Nullable<ListStatus> {
    if (mode.kind === "preview") return null;
    const matchStatus = describeMatches(mode.query);
    if (!isPartial) return matchStatus;
    return { isVisible: true, text: t("partial", { status: matchStatus.text }) };
  }

  function snapshotOf(rowKey: string): GraphNetworkListSnapshot {
    return toListSnapshot({ mode, rowKey, section });
  }

  function toRow(item: Item): GraphNetworkListRow {
    return { snapshot: () => snapshotOf(keyOf(item)) };
  }

  const status = describeStatus();

  return (
    <section
      aria-labelledby={title === undefined ? undefined : titleId}
      className="flex flex-col gap-2"
      ref={setSection}
    >
      {title === undefined && !canExpand ? null : (
        <div className="flex items-center justify-between gap-2">
          {title === undefined ? null : (
            <h3 className="min-w-0 font-heading text-base font-semibold text-ink" id={titleId}>
              {title}
            </h3>
          )}
          {canExpand ? (
            <Button
              aria-controls={itemsId}
              aria-expanded={mode.kind === "all"}
              className="ml-auto shrink-0"
              onClick={() => changeMode(mode.kind === "all" ? { kind: "preview" } : firstBatch)}
              size="sm"
              type="button"
              variant="link"
            >
              {mode.kind === "all" ? t("showLess") : t("showAll", { count: items.length })}
            </Button>
          ) : null}
        </div>
      )}
      {items.length === 0 ? <p className="text-sm text-muted-foreground">{emptyText}</p> : null}
      {canSearch ? (
        <div className={controlsStyle.block}>
          {mode.kind === "all" ? (
            <InputGroup className="h-9 w-full rounded-full">
              <InputGroupAddon>
                <Search aria-hidden />
              </InputGroupAddon>
              <InputGroupInput
                aria-controls={itemsId}
                aria-label={filterLabel}
                onChange={(event) => changeMode(toFirstBatch(event.target.value))}
                onKeyDown={(event) => {
                  if (event.key !== "Escape" || mode.query === "") return;
                  event.preventDefault();
                  changeMode(firstBatch);
                }}
                placeholder={filterLabel}
                ref={filterRef}
                type="search"
                value={mode.query}
              />
              {mode.query === "" ? null : (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    aria-label={t("clearFilter")}
                    onClick={clearFilter}
                    size="icon-xs"
                  >
                    <X aria-hidden />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
          ) : null}
          <p
            aria-live="polite"
            className={cn(NETWORK_PANEL_LIST.status, status?.isVisible === true ? null : "sr-only")}
            role="status"
          >
            {status?.text ?? null}
          </p>
        </div>
      ) : null}
      {items.length === 0 ? null : (
        <ul className={NETWORK_PANEL_STYLES.rowParts.list} id={itemsId} ref={itemsRef}>
          {visible.map((item) => (
            <li
              className={cn("min-w-0", controlsStyle.row)}
              data-network-row={keyOf(item)}
              key={keyOf(item)}
            >
              {renderItem(item, toRow(item))}
            </li>
          ))}
        </ul>
      )}
      {nextBatch > 0 ? (
        <Button
          aria-controls={itemsId}
          className="self-center"
          onClick={showMore}
          size="sm"
          type="button"
          variant="outline"
        >
          {t("showMore", { count: nextBatch })}
        </Button>
      ) : null}
      {footer?.(snapshotOf)}
    </section>
  );
}

export function restoreNetworkListRow({
  panel,
  snapshot,
}: {
  panel: HTMLElement;
  snapshot: GraphNetworkListSnapshot;
}): void {
  const body = panel.matches(PANEL_LIST_DOM.panelBody)
    ? panel
    : panel.querySelector<HTMLElement>(PANEL_LIST_DOM.panelBody);
  if (body !== null) body.scrollTop = snapshot.scrollTop;
  const row = [...panel.querySelectorAll<HTMLElement>(PANEL_LIST_DOM.row)].find(
    (element) => element.dataset.networkRow === snapshot.rowKey,
  );
  const control =
    row?.querySelector<HTMLElement>(PANEL_LIST_DOM.control) ??
    body?.querySelector<HTMLElement>(PANEL_LIST_DOM.control);
  control?.focus({ preventScroll: true });
}

function toFirstBatch(query: string): PanelListMode {
  return { kind: "all", limit: NETWORK_PANEL_LIST.batch, query };
}

function toInitialMode({
  initial,
  preview,
}: {
  initial: Nullable<GraphNetworkListSnapshot>;
  preview: Nullable<number>;
}): PanelListMode {
  if (initial === null) return preview === null ? toFirstBatch("") : { kind: "preview" };
  if (!initial.expanded && preview !== null) return { kind: "preview" };
  return {
    kind: "all",
    limit: Math.max(initial.limit, NETWORK_PANEL_LIST.batch),
    query: initial.query,
  };
}

function toListSnapshot({
  mode,
  rowKey,
  section,
}: {
  mode: PanelListMode;
  rowKey: string;
  section: Nullable<HTMLElement>;
}): GraphNetworkListSnapshot {
  return {
    expanded: mode.kind === "all",
    limit: mode.kind === "all" ? mode.limit : NETWORK_PANEL_LIST.batch,
    query: mode.kind === "all" ? mode.query : "",
    rowKey,
    scrollTop: section === null ? 0 : readGraphNeighborScrollTop(section),
  };
}
