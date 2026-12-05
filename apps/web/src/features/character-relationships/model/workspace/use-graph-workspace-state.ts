"use client";

import type { Nullable, RelationshipCategory, RelationshipType } from "@app/shared";

import { useSearchParams } from "next/navigation";
import { useQueryStates } from "nuqs";
import { useEffect, useRef } from "react";

import type { TreeOptions } from "./graph-tree-scene";
import type {
  GraphNetworkFilterValues,
  GraphPersonLines,
  GraphPersonMode,
  GraphTreeScope,
  GraphWorkspaceParams,
  GraphWorkspaceView,
} from "./graph-workspace-params";

import {
  canonicalizeGraphWorkspaceParams,
  GRAPH_WORKSPACE_RESET,
  graphWorkspaceParsers,
  loadGraphWorkspaceParams,
  needsGraphWorkspaceCanonicalReplace,
  normalizeGraphNetworkFilters,
  normalizeGraphWorkspaceFilters,
  toTreeLinks,
  TREE_LINKS_DEFAULT,
} from "./graph-workspace-params";

const HISTORY = {
  push: { history: "push" },
  replace: { history: "replace" },
} as const;

export type GraphPathOrigin = "details" | "toolbar";

export type GraphWorkspaceState = {
  actions: GraphWorkspaceActions;
  params: GraphWorkspaceParams;
};

type GraphWorkspaceActions = {
  chooseCharacter: (characterId: string) => void;
  clearCharacter: () => void;
  clearNetworkFocus: () => void;
  closePath: () => void;
  exploreFromPath: (characterId: string) => void;
  focusNetworkGroup: (key: Nullable<string>) => void;
  makeCenter: (characterId: string) => void;
  openPath: (request: {
    from: Nullable<string>;
    origin?: GraphPathOrigin;
    to?: Nullable<string>;
  }) => void;
  openTree: (characterId: string) => void;
  resetFilters: () => void;
  resetMap: () => void;
  resetNetworkFilters: () => void;
  resetNetworkMap: () => void;
  resetTreeLinks: () => void;
  setDepth: (depth: number) => void;
  setFilters: (filters: { categories: RelationshipCategory[]; types: RelationshipType[] }) => void;
  setGenerations: (generations: { treeDown: number; treeUp: number }) => void;
  setNetworkFilters: (filters: GraphNetworkFilterValues) => void;
  setPathEndpoints: (endpoints: { from: Nullable<string>; to: Nullable<string> }) => void;
  setPersonLines: (lines: GraphPersonLines) => void;
  setPersonMode: (personMode: GraphPersonMode) => void;
  setTreeOptions: (options: TreeOptions) => void;
  setTreeScope: (scope: { characterId: Nullable<string>; treeScope: GraphTreeScope }) => void;
  setView: (view: GraphWorkspaceView) => void;
};

export function useGraphWorkspaceState(): GraphWorkspaceState {
  const [rawParams, setParams] = useQueryStates(graphWorkspaceParsers);
  const search = useSearchParams();
  const params = canonicalizeGraphWorkspaceParams(rawParams);
  const searchString = search.toString();
  const replacedSearch = useRef<Nullable<string>>(null);

  useEffect(() => {
    const urlSearch = new URLSearchParams(searchString);
    const urlCanonical = canonicalizeGraphWorkspaceParams(loadGraphWorkspaceParams(urlSearch));
    if (!needsGraphWorkspaceCanonicalReplace({ canonical: urlCanonical, search: urlSearch })) {
      replacedSearch.current = null;
      return;
    }
    if (replacedSearch.current === searchString) return;
    replacedSearch.current = searchString;
    void setParams(urlCanonical, HISTORY.replace);
  }, [searchString, setParams]);

  const actions: GraphWorkspaceActions = {
    chooseCharacter: (characterId) => void setParams({ characterId }, HISTORY.push),
    clearCharacter: () => void setParams({ characterId: null }, HISTORY.push),
    clearNetworkFocus: () => void setParams({ networkFocus: null }, HISTORY.replace),
    closePath: () => void setParams({ from: null, path: false, to: null }, HISTORY.replace),
    exploreFromPath: (characterId) =>
      void setParams(
        { characterId, from: null, path: false, to: null, view: "person" },
        HISTORY.push,
      ),
    focusNetworkGroup: (networkFocus) => void setParams({ networkFocus }, HISTORY.push),
    makeCenter: (characterId) =>
      void setParams(
        {
          characterId,
          treeScope: "branch",
          view: params.view === "network" ? "person" : params.view,
        },
        HISTORY.push,
      ),
    openPath: ({ from, to }) => void setParams({ from, path: true, to: to ?? null }, HISTORY.push),
    openTree: (characterId) =>
      void setParams({ characterId, treeScope: "branch", view: "tree" }, HISTORY.push),
    resetFilters: () => void setParams(GRAPH_WORKSPACE_RESET.filters, HISTORY.replace),
    resetMap: () => void setParams(GRAPH_WORKSPACE_RESET.map, HISTORY.push),
    resetNetworkFilters: () =>
      void setParams(GRAPH_WORKSPACE_RESET.networkFilters, HISTORY.replace),
    resetNetworkMap: () => void setParams(GRAPH_WORKSPACE_RESET.network, HISTORY.push),
    resetTreeLinks: () => void setParams({ treeLinks: TREE_LINKS_DEFAULT }, HISTORY.replace),
    setDepth: (depth) => void setParams({ depth }, HISTORY.replace),
    setFilters: (filters) =>
      void setParams(normalizeGraphWorkspaceFilters(filters), HISTORY.replace),
    setGenerations: (generations) => void setParams(generations, HISTORY.replace),
    setNetworkFilters: (filters) =>
      void setParams(
        { ...normalizeGraphWorkspaceFilters(filters), ...normalizeGraphNetworkFilters(filters) },
        HISTORY.replace,
      ),
    setPathEndpoints: (endpoints) => void setParams(endpoints, HISTORY.replace),
    setPersonLines: (lines) => void setParams({ lines }, HISTORY.replace),
    setPersonMode: (personMode) => void setParams({ personMode }, HISTORY.replace),
    setTreeOptions: (options) =>
      void setParams({ treeLinks: toTreeLinks(options) }, HISTORY.replace),
    setTreeScope: (scope) => void setParams(scope, HISTORY.push),
    setView: (view) => void setParams({ view }, HISTORY.push),
  };

  return { actions, params };
}
