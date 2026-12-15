import type { FilterDimension } from "@/lib/filters/count-active-dimensions";

import { filterFieldsDimension } from "@/lib/filters/count-active-dimensions";

import type { TreeOptions } from "./graph-tree-scene";
import type {
  GraphNetworkFilterValues,
  GraphRelationshipFilterValues,
} from "./graph-workspace-params";

import { TREE_OPTION_KEYS, TREE_SCENE } from "./graph-tree-scene";
import { GRAPH_WORKSPACE_RESET } from "./graph-workspace-params";

type GraphFilterPanel<T> = {
  defaults: T;
  dimensions: readonly FilterDimension<T>[];
};

type GraphFilterPanels = {
  network: GraphFilterPanel<GraphNetworkFilterValues>;
  person: GraphFilterPanel<GraphRelationshipFilterValues>;
  tree: GraphFilterPanel<TreeOptions>;
};

const RELATIONSHIP_DIMENSIONS = [
  filterFieldsDimension<GraphRelationshipFilterValues>({ id: "categories", keys: ["categories"] }),
  filterFieldsDimension<GraphRelationshipFilterValues>({ id: "types", keys: ["types"] }),
];

export const GRAPH_FILTER_PANELS: GraphFilterPanels = {
  network: {
    defaults: GRAPH_WORKSPACE_RESET.networkFilters,
    dimensions: [
      filterFieldsDimension<GraphNetworkFilterValues>({ id: "groups", keys: ["networkGroups"] }),
      filterFieldsDimension<GraphNetworkFilterValues>({ id: "roles", keys: ["networkRoles"] }),
      ...RELATIONSHIP_DIMENSIONS,
    ],
  },
  person: {
    defaults: GRAPH_WORKSPACE_RESET.filters,
    dimensions: RELATIONSHIP_DIMENSIONS,
  },
  tree: {
    defaults: TREE_SCENE.defaultOptions,
    dimensions: [filterFieldsDimension<TreeOptions>({ id: "links", keys: TREE_OPTION_KEYS })],
  },
};
