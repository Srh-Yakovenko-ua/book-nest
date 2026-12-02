import type { CharacterGraphEdgeView, Nullable } from "@app/shared";

import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const logger = vi.hoisted(() => ({ warn: vi.fn() }));

vi.mock("@/lib/logger", () => ({
  createLogger: () => ({ debug: vi.fn(), error: vi.fn(), info: vi.fn(), warn: logger.warn }),
}));

import type { GraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";

import {
  makeRelationshipGraph,
  makeRelationshipGraphEdge,
  makeRelationshipGraphNode,
} from "../../model/relationships.fixtures";
import { toGraphConnectionId } from "../../model/workspace/graph-connections";
import { EMPTY_GENEALOGY_EXPANSION } from "../../model/workspace/graph-genealogy-scene";
import { EMPTY_NETWORK_EXPANSION } from "../../model/workspace/graph-network-scene";
import { EMPTY_PERSON_EXPANSION } from "../../model/workspace/graph-person-scene";
import { TREE_SCENE } from "../../model/workspace/graph-tree-scene";
import { loadGraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";
import { buildGraphWorkspacePresentation } from "../../model/workspace/graph-workspace-presentation";
import { useGraphPersonSkeleton } from "./use-graph-person-skeleton";

type SkeletonInput = Parameters<typeof useGraphPersonSkeleton>[0];

const CHARACTER = {
  anna: "a1a1a1a1-0000-4000-8000-000000000001",
  boris: "b2b2b2b2-0000-4000-8000-000000000002",
  clara: "c3c3c3c3-0000-4000-8000-000000000003",
  root: "0d0d0d0d-0000-4000-8000-000000000000",
} as const;

const CONTEXT = {
  first: "book:first-root",
  second: "book:second-root",
};

const NODES = Object.entries(CHARACTER).map(([name, id]) =>
  makeRelationshipGraphNode({ id, name }),
);

const ONE_PATH_TO_CLARA = [
  edgeBetween(CHARACTER.root, CHARACTER.anna),
  edgeBetween(CHARACTER.root, CHARACTER.boris),
  edgeBetween(CHARACTER.boris, CHARACTER.clara),
];

const TWO_PATHS_TO_CLARA = [...ONE_PATH_TO_CLARA, edgeBetween(CHARACTER.anna, CHARACTER.clara)];

describe("useGraphPersonSkeleton", () => {
  it("returns no skeleton while there is no presentation", () => {
    const { result } = renderHook(() =>
      useGraphPersonSkeleton({ contextKey: CONTEXT.first, presentation: null }),
    );

    expect(result.current).toBeNull();
  });

  it("links a character with two paths to the smaller id in a fresh context", () => {
    const { result } = renderHook(() =>
      useGraphPersonSkeleton({
        contextKey: CONTEXT.first,
        presentation: presentationOf(TWO_PATHS_TO_CLARA),
      }),
    );

    expect(result.current?.predecessorById.get(CHARACTER.clara)).toBe(CHARACTER.anna);
  });

  it("keeps the remembered predecessor when a second path to the character appears", () => {
    const { rerender, result } = renderHook(
      (input: SkeletonInput) => useGraphPersonSkeleton(input),
      {
        initialProps: {
          contextKey: CONTEXT.first,
          presentation: presentationOf(ONE_PATH_TO_CLARA),
        },
      },
    );

    rerender({ contextKey: CONTEXT.first, presentation: presentationOf(TWO_PATHS_TO_CLARA) });

    expect(result.current?.predecessorById.get(CHARACTER.clara)).toBe(CHARACTER.boris);
  });

  it("forgets the remembered predecessor once the context changes", () => {
    const { rerender, result } = renderHook(
      (input: SkeletonInput) => useGraphPersonSkeleton(input),
      {
        initialProps: {
          contextKey: CONTEXT.first,
          presentation: presentationOf(ONE_PATH_TO_CLARA),
        },
      },
    );

    rerender({ contextKey: CONTEXT.second, presentation: presentationOf(TWO_PATHS_TO_CLARA) });

    expect(result.current?.predecessorById.get(CHARACTER.clara)).toBe(CHARACTER.anna);
  });

  it("renders once and keeps the same skeleton when nothing changes", () => {
    const input: SkeletonInput = {
      contextKey: CONTEXT.first,
      presentation: presentationOf(TWO_PATHS_TO_CLARA),
    };
    let renders = 0;
    const { rerender, result } = renderHook(
      (props: SkeletonInput) => {
        renders += 1;
        return useGraphPersonSkeleton(props);
      },
      { initialProps: input },
    );
    const settled = { renders, skeleton: result.current };

    rerender(input);

    expect(renders).toBe(settled.renders + 1);
    expect(result.current).toEqual(settled.skeleton);
  });
});

describe("useGraphPersonSkeleton missing predecessor report", () => {
  afterEach(() => {
    logger.warn.mockClear();
  });

  it("stays quiet while every character has a predecessor", () => {
    renderHook(() =>
      useGraphPersonSkeleton({
        contextKey: CONTEXT.first,
        presentation: presentationOf(TWO_PATHS_TO_CLARA),
      }),
    );

    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("warns once with the character left without a predecessor", () => {
    renderHook(() =>
      useGraphPersonSkeleton({
        contextKey: CONTEXT.first,
        presentation: presentationWithout(toGraphConnectionId(CHARACTER.boris, CHARACTER.clara)),
      }),
    );

    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(expect.any(String), CHARACTER.clara);
  });

  it("does not warn again on a rerender with the same characters missing", () => {
    const claraLink = toGraphConnectionId(CHARACTER.boris, CHARACTER.clara);
    const { rerender } = renderHook((input: SkeletonInput) => useGraphPersonSkeleton(input), {
      initialProps: { contextKey: CONTEXT.first, presentation: presentationWithout(claraLink) },
    });

    rerender({ contextKey: CONTEXT.first, presentation: presentationWithout(claraLink) });

    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it("does not warn again when the same characters go missing after a complete scene", () => {
    const claraLink = toGraphConnectionId(CHARACTER.boris, CHARACTER.clara);
    const { rerender } = renderHook((input: SkeletonInput) => useGraphPersonSkeleton(input), {
      initialProps: { contextKey: CONTEXT.first, presentation: presentationWithout(claraLink) },
    });

    rerender({ contextKey: CONTEXT.first, presentation: presentationOf(ONE_PATH_TO_CLARA) });
    rerender({ contextKey: CONTEXT.first, presentation: presentationWithout(claraLink) });

    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it("warns again once a different character is left without a predecessor", () => {
    const { rerender } = renderHook((input: SkeletonInput) => useGraphPersonSkeleton(input), {
      initialProps: {
        contextKey: CONTEXT.first,
        presentation: presentationWithout(toGraphConnectionId(CHARACTER.boris, CHARACTER.clara)),
      },
    });

    rerender({
      contextKey: CONTEXT.first,
      presentation: presentationWithout(toGraphConnectionId(CHARACTER.root, CHARACTER.anna)),
    });

    expect(logger.warn).toHaveBeenLastCalledWith(expect.any(String), CHARACTER.anna);
  });
});

function edgeBetween(source: string, target: string): CharacterGraphEdgeView {
  return makeRelationshipGraphEdge({ id: `${source}:${target}`, source, target });
}

function presentationOf(edges: CharacterGraphEdgeView[]) {
  return buildGraphWorkspacePresentation({
    data: {
      graph: makeRelationshipGraph({ edges, nodes: NODES }),
      kind: "graph",
    },
    genealogy: EMPTY_GENEALOGY_EXPANSION,
    network: EMPTY_NETWORK_EXPANSION,
    networkFocus: null,
    params: { ...loadGraphWorkspaceParams(new URLSearchParams()), characterId: CHARACTER.root },
    person: EMPTY_PERSON_EXPANSION,
    treeOptions: TREE_SCENE.defaultOptions,
  });
}

function presentationWithout(connectionId: string): Nullable<GraphWorkspacePresentation> {
  const presentation = presentationOf(ONE_PATH_TO_CLARA);
  if (presentation === null) return null;
  return {
    ...presentation,
    connections: presentation.connections.filter((connection) => connection.id !== connectionId),
  };
}
