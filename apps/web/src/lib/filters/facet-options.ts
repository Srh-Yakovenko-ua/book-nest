import type { FacetOption, FacetOptionsStatus } from "@/components/facet-multiselect";

type FacetOptionsQueryState = {
  isError: boolean;
  isLoading: boolean;
};

type WithSelectedFacetOptionsInput = {
  countsKnown: boolean;
  fallbackLabel: (value: string) => string;
  options: readonly FacetOption[];
  optionsFiltered?: boolean;
  resolveLabel?: (value: string) => string | undefined;
  selected: readonly string[];
  stableOptions?: readonly FacetOption[];
};

export function facetOptionsStatus({
  isError,
  isLoading,
}: FacetOptionsQueryState): FacetOptionsStatus {
  if (isLoading) return "pending";
  if (isError) return "error";
  return "success";
}

export function withSelectedFacetOptions({
  countsKnown,
  fallbackLabel,
  options,
  optionsFiltered = false,
  resolveLabel,
  selected,
  stableOptions = [],
}: WithSelectedFacetOptionsInput): FacetOption[] {
  const current = uniqueByValue(options).map(({ count, label, value }) =>
    countsKnown && count !== undefined ? { count, label, value } : { label, value },
  );
  const listed = new Set(current.map((option) => option.value));
  const missingCountConfirmed = countsKnown && !optionsFiltered;
  const missing = [...new Set(selected)]
    .filter((value) => !listed.has(value))
    .map((value) => {
      const label =
        stableOptions.find((option) => option.value === value)?.label ??
        resolveLabel?.(value) ??
        fallbackLabel(value);
      return missingCountConfirmed ? { count: 0, label, value } : { label, value };
    });

  return [...current, ...missing];
}

function uniqueByValue(options: readonly FacetOption[]): FacetOption[] {
  const seen = new Set<string>();
  return options.filter((option) => {
    if (seen.has(option.value)) return false;
    seen.add(option.value);
    return true;
  });
}
