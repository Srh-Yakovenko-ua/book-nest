import type { TreeOptionKey, TreeOptions } from "./graph-tree-scene";

import { TREE_OPTION_KEYS, TREE_SCENE } from "./graph-tree-scene";

export type TreeFilterChange = {
  direction: "hidden" | "shown";
  key: TreeOptionKey;
};

export function toTreeFilterChanges(options: TreeOptions): TreeFilterChange[] {
  return TREE_OPTION_KEYS.flatMap((key): TreeFilterChange[] => {
    const isShownByDefault = TREE_SCENE.defaultOptions[key];
    if (options[key] === isShownByDefault) return [];
    return [{ direction: isShownByDefault ? "hidden" : "shown", key }];
  });
}
