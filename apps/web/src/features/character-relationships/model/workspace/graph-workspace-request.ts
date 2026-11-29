import {
  type BookDetailsView,
  type BookFamilyTreeView,
  type CharacterGraphView,
  type FamilyTreeGraphView,
  getInverseRelationshipType,
  isCatalogRelationshipType,
  type Nullable,
  type RelationshipCategory,
  type RelationshipType,
  RelationshipTypeSchema,
} from "@app/shared";

import type { BookCharacterGraphControllerGetParams } from "@/shared/api/generated/model";

import { assertNever } from "@/lib/assert-never";

import type { GraphWorkspaceParams } from "./graph-workspace-params";

export type GraphReaderKey = {
  currentPage: Nullable<number>;
  finishedAt: Nullable<string>;
  readingStatus: string;
};

export type GraphWorkspaceFilters = {
  categories: RelationshipCategory[];
  types: RelationshipType[];
};

export type GraphWorkspaceGraphRequest = Exclude<GraphWorkspaceSceneRequest, { kind: "genealogy" }>;

export type GraphWorkspacePathRequest = GraphWorkspaceFilters & {
  fromId: string;
  kind: "path";
  toId: string;
};

export type GraphWorkspaceSceneData =
  | { genealogy: BookFamilyTreeView; kind: "genealogy" }
  | { graph: CharacterGraphView; kind: "graph" }
  | { kind: "tree"; tree: FamilyTreeGraphView };

export type GraphWorkspaceSceneRequest =
  | { ancestors: number; descendants: number; focusCharacterId: string; kind: "tree" }
  | {
      depth: number;
      filters: Pick<GraphWorkspaceFilters, "categories">;
      focusCharacterId: string;
      kind: "person";
    }
  | { filters: GraphWorkspaceFilters; kind: "network" }
  | { kind: "genealogy" };

export function toBookGraphRequestParams(
  request: GraphWorkspaceGraphRequest,
): BookCharacterGraphControllerGetParams {
  switch (request.kind) {
    case "network":
      return { clusterBy: "group", mode: "all", ...toFilterParams(request.filters) };
    case "person":
      return {
        depth: request.depth,
        focusCharacterId: request.focusCharacterId,
        mode: "all",
        ...toCategoryParams(request.filters),
      };
    case "tree":
      return {
        ancestors: request.ancestors,
        descendants: request.descendants,
        focusCharacterId: request.focusCharacterId,
        projection: "family_tree",
      };
    default:
      return assertNever(request);
  }
}

export function toGraphReaderKey(book: BookDetailsView): GraphReaderKey {
  return {
    currentPage: book.readingProgress?.currentPage ?? null,
    finishedAt: book.readingProgress?.finishedAt ?? null,
    readingStatus: book.readingStatus,
  };
}

export function toGraphWorkspacePathRequest(
  params: GraphWorkspaceParams,
): Nullable<GraphWorkspacePathRequest> {
  if (!params.path || params.from === null || params.to === null || params.from === params.to) {
    return null;
  }
  return {
    categories: params.categories,
    fromId: params.from,
    kind: "path",
    toId: params.to,
    types: withInverseRelationshipTypes(params.types),
  };
}

export function toGraphWorkspaceSceneRequest(
  params: GraphWorkspaceParams,
): Nullable<GraphWorkspaceSceneRequest> {
  if (params.path) return null;
  switch (params.view) {
    case "network":
      return { filters: { categories: params.categories, types: params.types }, kind: "network" };
    case "person":
      return params.characterId === null
        ? null
        : {
            depth: params.depth,
            filters: { categories: params.categories },
            focusCharacterId: params.characterId,
            kind: "person",
          };
    case "tree":
      if (params.treeScope === "full") return { kind: "genealogy" };
      return params.characterId === null
        ? null
        : {
            ancestors: params.treeUp,
            descendants: params.treeDown,
            focusCharacterId: params.characterId,
            kind: "tree",
          };
    default:
      return assertNever(params.view);
  }
}

function toCategoryParams({ categories }: Pick<GraphWorkspaceFilters, "categories">) {
  return categories.length === 0 ? {} : { categories };
}

function toFilterParams(filters: GraphWorkspaceFilters) {
  return {
    ...toCategoryParams(filters),
    ...(filters.types.length === 0 ? {} : { relationshipTypes: filters.types }),
  };
}

function withInverseRelationshipTypes(types: readonly RelationshipType[]): RelationshipType[] {
  const expanded = new Set(types);
  for (const type of types) {
    if (!isCatalogRelationshipType(type)) continue;
    const inverse = getInverseRelationshipType(type);
    if (inverse !== null) expanded.add(inverse);
  }
  return RelationshipTypeSchema.options.filter((type) => expanded.has(type));
}
