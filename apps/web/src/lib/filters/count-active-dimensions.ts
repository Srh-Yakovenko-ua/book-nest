import { isSameFilterValue } from "./filter-equality";

export type FilterDimension<T> = {
  id: string;
  isActive: (values: T, defaults: T) => boolean;
};

type FilterFieldsDimensionOptions<T> = {
  id: string;
  keys: readonly (keyof T)[];
};

export function countActiveDimensions<T>(
  values: T,
  defaults: T,
  dimensions: readonly FilterDimension<T>[],
): number {
  return dimensions.filter((dimension) => dimension.isActive(values, defaults)).length;
}

export function filterFieldsDimension<T extends object>({
  id,
  keys,
}: FilterFieldsDimensionOptions<T>): FilterDimension<T> {
  return {
    id,
    isActive: (values, defaults) =>
      keys.some((key) => !isSameFilterValue(values[key], defaults[key])),
  };
}
