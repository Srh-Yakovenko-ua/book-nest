import { isEqual as isSameInstant } from "date-fns";

type FilterRecord = Readonly<Record<string, unknown>>;

export function areFilterValuesEqual(left: FilterRecord, right: FilterRecord): boolean {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => isSameFilterValue(left[key], right[key]));
}

export function isSameFilterValue(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) && Array.isArray(right)) return isSameSet(left, right);
  if (left instanceof Date && right instanceof Date) return isSameInstant(left, right);
  if (isPlainRecord(left) && isPlainRecord(right)) return areFilterValuesEqual(left, right);
  return Object.is(left, right);
}

function isPlainRecord(value: unknown): value is FilterRecord {
  return (
    typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype
  );
}

function isSameSet(left: readonly unknown[], right: readonly unknown[]): boolean {
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  return leftSet.size === rightSet.size && [...leftSet].every((item) => rightSet.has(item));
}
