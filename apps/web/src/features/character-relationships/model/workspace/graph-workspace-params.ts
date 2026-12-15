import {
  type BookCharacterImportance,
  BookCharacterImportanceSchema,
  CHARACTER_GRAPH_DEPTH_DEFAULT,
  CHARACTER_GRAPH_DEPTH_MAX,
  CHARACTER_GRAPH_DEPTH_MIN,
  FAMILY_TREE_GENERATIONS,
  type Nullable,
  RELATIONSHIP_CATEGORY_TYPES,
  type RelationshipCategory,
  RelationshipCategorySchema,
  type RelationshipType,
  RelationshipTypeSchema,
} from "@app/shared";
import {
  createLoader,
  createParser,
  createSerializer,
  type inferParserType,
  parseAsArrayOf,
  parseAsStringLiteral,
} from "nuqs/server";
import { z } from "zod";

import type { TreeOptionKey, TreeOptions } from "./graph-tree-scene";

import { TREE_OPTION_KEYS, TREE_SCENE } from "./graph-tree-scene";

export const GRAPH_WORKSPACE_VIEWS = ["person", "tree", "network"] as const;

export const GRAPH_PERSON_MODES = ["map", "list"] as const;

export const GRAPH_PERSON_LINES = ["primary", "all"] as const;

export const GRAPH_TREE_SCOPES = ["branch", "full"] as const;

export type GraphNetworkFilters = Pick<GraphWorkspaceParams, "networkGroups" | "networkRoles">;

export type GraphNetworkFilterValues = Pick<
  GraphWorkspaceParams,
  "categories" | "networkGroups" | "networkRoles" | "types"
>;

export type GraphPersonLines = (typeof GRAPH_PERSON_LINES)[number];

export type GraphPersonMode = (typeof GRAPH_PERSON_MODES)[number];

export type GraphRelationshipFilterValues = Pick<GraphWorkspaceParams, "categories" | "types">;

export type GraphTreeScope = (typeof GRAPH_TREE_SCOPES)[number];

export type GraphWorkspaceParams = inferParserType<typeof graphWorkspaceParsers>;

export type GraphWorkspaceView = (typeof GRAPH_WORKSPACE_VIEWS)[number];

const UuidSchema = z.uuid();

const NETWORK_PARAMS = {
  compatibleLegacyGrouping: "group",
  keyPattern: /^[a-z0-9_-]{1,64}$/,
  legacyGroupings: ["group", "components", "importance"],
  roles: BookCharacterImportanceSchema.options,
} as const;

const TREE_LINKS = {
  none: "none",
  separator: ",",
} as const;

const parseAsTreeLinks = createParser<TreeOptionKey[]>({
  eq: (left, right) =>
    left.length === right.length && left.every((key, index) => key === right[index]),
  parse: (value: string) => {
    if (value === TREE_LINKS.none) return [];
    const tokens = value.split(TREE_LINKS.separator);
    const keys = TREE_OPTION_KEYS.filter((key) => tokens.includes(key));
    return tokens.every((token) => keys.some((key) => key === token)) ? keys : null;
  },
  serialize: (keys: readonly TreeOptionKey[]) => {
    const ordered = TREE_OPTION_KEYS.filter((key) => keys.includes(key));
    return ordered.length === 0 ? TREE_LINKS.none : ordered.join(TREE_LINKS.separator);
  },
});

export const TREE_LINKS_DEFAULT: TreeOptionKey[] = TREE_OPTION_KEYS.filter(
  (key) => TREE_SCENE.defaultOptions[key],
);

const parseAsUuid = createParser({
  parse: (value: string) => (UuidSchema.safeParse(value).success ? value.toLowerCase() : null),
  serialize: (value: string) => value,
});

const parseAsNetworkKey = createParser({
  parse: (value: string) => {
    const key = value.toLowerCase();
    return NETWORK_PARAMS.keyPattern.test(key) ? key : null;
  },
  serialize: (value: string) => value,
});

const parseAsPathFlag = createParser<boolean>({
  parse: (value: string) => (value === "1" ? true : null),
  serialize: () => "1",
});

function parseAsBoundedInteger({ max, min }: { max: number; min: number }) {
  return createParser({
    parse: (value: string) => {
      if (!/^\d+$/.test(value)) return null;
      const parsed = Number.parseInt(value, 10);
      return parsed >= min && parsed <= max ? parsed : null;
    },
    serialize: (value: number) => String(value),
  });
}

const generationsParser = parseAsBoundedInteger({
  max: FAMILY_TREE_GENERATIONS.max,
  min: FAMILY_TREE_GENERATIONS.min,
}).withDefault(FAMILY_TREE_GENERATIONS.default);

export const graphWorkspaceParsers = {
  categories: parseAsArrayOf(parseAsStringLiteral(RelationshipCategorySchema.options)).withDefault(
    [],
  ),
  characterId: parseAsUuid,
  depth: parseAsBoundedInteger({
    max: CHARACTER_GRAPH_DEPTH_MAX,
    min: CHARACTER_GRAPH_DEPTH_MIN,
  }).withDefault(CHARACTER_GRAPH_DEPTH_DEFAULT),
  from: parseAsUuid,
  lines: parseAsStringLiteral(GRAPH_PERSON_LINES).withDefault("primary"),
  networkFocus: parseAsNetworkKey,
  networkGroup: parseAsStringLiteral(NETWORK_PARAMS.legacyGroupings),
  networkGroups: parseAsArrayOf(parseAsNetworkKey).withDefault([]),
  networkRoles: parseAsArrayOf(parseAsStringLiteral(NETWORK_PARAMS.roles)).withDefault([]),
  path: parseAsPathFlag.withDefault(false),
  personMode: parseAsStringLiteral(GRAPH_PERSON_MODES).withDefault("map"),
  to: parseAsUuid,
  treeDown: generationsParser,
  treeLinks: parseAsTreeLinks.withDefault(TREE_LINKS_DEFAULT),
  treeScope: parseAsStringLiteral(GRAPH_TREE_SCOPES).withDefault("branch"),
  treeUp: generationsParser,
  types: parseAsArrayOf(parseAsStringLiteral(RelationshipTypeSchema.options)).withDefault([]),
  view: parseAsStringLiteral(GRAPH_WORKSPACE_VIEWS).withDefault("person"),
};

const serializeGraphWorkspaceParams = createSerializer(graphWorkspaceParsers);

export const loadGraphWorkspaceParams = createLoader(graphWorkspaceParsers);

const FILTERS_RESET = {
  categories: [],
  types: [],
} satisfies Pick<GraphWorkspaceParams, "categories" | "types">;

const NETWORK_FILTERS_RESET = {
  networkGroups: [],
  networkRoles: [],
} satisfies GraphNetworkFilters;

export const GRAPH_WORKSPACE_RESET = {
  filters: FILTERS_RESET,
  map: {
    ...FILTERS_RESET,
    characterId: null,
    depth: CHARACTER_GRAPH_DEPTH_DEFAULT,
    lines: "primary",
  },
  network: {
    ...FILTERS_RESET,
    ...NETWORK_FILTERS_RESET,
    from: null,
    networkFocus: null,
    networkGroup: null,
    path: false,
    to: null,
  },
  networkFilters: {
    ...FILTERS_RESET,
    ...NETWORK_FILTERS_RESET,
  },
} satisfies {
  filters: Pick<GraphWorkspaceParams, "categories" | "types">;
  map: Pick<GraphWorkspaceParams, "categories" | "characterId" | "depth" | "lines" | "types">;
  network: Pick<
    GraphWorkspaceParams,
    | "categories"
    | "from"
    | "networkFocus"
    | "networkGroup"
    | "networkGroups"
    | "networkRoles"
    | "path"
    | "to"
    | "types"
  >;
  networkFilters: GraphNetworkFilterValues;
};

export function canonicalizeGraphWorkspaceParams(
  params: GraphWorkspaceParams,
): GraphWorkspaceParams {
  const isNetwork = params.view === "network";
  const keepsNetworkFocus =
    isNetwork &&
    (params.networkGroup === null ||
      params.networkGroup === NETWORK_PARAMS.compatibleLegacyGrouping);
  return {
    ...params,
    ...normalizeGraphWorkspaceFilters({ categories: params.categories, types: params.types }),
    ...normalizeGraphNetworkFilters(isNetwork ? params : NETWORK_FILTERS_RESET),
    from: params.path ? params.from : null,
    lines: params.view === "person" ? params.lines : "primary",
    networkFocus: keepsNetworkFocus ? params.networkFocus : null,
    networkGroup: null,
    personMode: params.view === "person" ? params.personMode : "map",
    to: params.path ? params.to : null,
  };
}

export function countGraphNetworkFilters(params: GraphNetworkFilterValues): number {
  return (
    countGraphWorkspaceFilters(params) + params.networkGroups.length + params.networkRoles.length
  );
}

export function countGraphWorkspaceFilters(
  params: Pick<GraphWorkspaceParams, "categories" | "types">,
): number {
  return params.categories.length + params.types.length;
}

export function isGraphWorkspaceMapChanged(
  params: Pick<GraphWorkspaceParams, "categories" | "characterId" | "depth" | "lines" | "types">,
): boolean {
  return (
    params.characterId !== null ||
    countGraphWorkspaceFilters(params) > 0 ||
    params.depth !== CHARACTER_GRAPH_DEPTH_DEFAULT ||
    params.lines !== GRAPH_WORKSPACE_RESET.map.lines
  );
}

export function needsGraphWorkspaceCanonicalReplace({
  canonical,
  search,
}: {
  canonical: GraphWorkspaceParams;
  search: URLSearchParams;
}): boolean {
  const expected = new URLSearchParams(serializeGraphWorkspaceParams(canonical));
  return Object.keys(graphWorkspaceParsers).some(
    (key) => (search.get(key) ?? null) !== (expected.get(key) ?? null),
  );
}

export function normalizeGraphNetworkFilters({
  networkGroups,
  networkRoles,
}: {
  networkGroups: readonly string[];
  networkRoles: readonly BookCharacterImportance[];
}): GraphNetworkFilters {
  return {
    networkGroups: [...new Set(networkGroups)].sort(),
    networkRoles: NETWORK_PARAMS.roles.filter((role) => networkRoles.includes(role)),
  };
}

export function normalizeGraphWorkspaceFilters({
  categories,
  types,
}: {
  categories: readonly RelationshipCategory[];
  types: readonly RelationshipType[];
}): { categories: RelationshipCategory[]; types: RelationshipType[] } {
  const selectedCategories = RelationshipCategorySchema.options.filter((category) =>
    categories.includes(category),
  );
  const allowedTypes = toAllowedGraphWorkspaceTypes(selectedCategories);
  const selectedTypes = RelationshipTypeSchema.options.filter(
    (type) => types.includes(type) && (allowedTypes === null || allowedTypes.has(type)),
  );
  return { categories: selectedCategories, types: selectedTypes };
}

export function toAllowedGraphWorkspaceTypes(
  categories: readonly RelationshipCategory[],
): Nullable<ReadonlySet<RelationshipType>> {
  if (categories.length === 0) return null;
  return new Set(categories.flatMap((category) => RELATIONSHIP_CATEGORY_TYPES[category]));
}

export function toTreeLinks(options: TreeOptions): TreeOptionKey[] {
  return TREE_OPTION_KEYS.filter((key) => options[key]);
}

export function toTreeOptions(links: readonly TreeOptionKey[]): TreeOptions {
  return {
    distant: links.includes("distant"),
    exUnions: links.includes("exUnions"),
    guardians: links.includes("guardians"),
    marriages: links.includes("marriages"),
    siblings: links.includes("siblings"),
  };
}
