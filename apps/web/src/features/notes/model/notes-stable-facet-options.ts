import type { FacetOption } from "@/components/facet-multiselect";

import { assertNever } from "@/lib/assert-never";

export type NoteCharacterLabel =
  | { kind: "loading" }
  | { kind: "name"; name: string }
  | { kind: "unavailable" }
  | { kind: "unknown" };

export type NoteCharacterLabelStatus = "error" | "loading" | "success";

type NoteCharacterLabelSources = {
  base: { options: readonly FacetOption[] | undefined; status: NoteCharacterLabelStatus };
  contextual: readonly FacetOption[] | undefined;
};

type WithSelectedFacetOptionsInput = {
  countsKnown: boolean;
  labelOf: (value: string) => string;
  options: readonly FacetOption[];
  selected: readonly string[];
};

export function noteCharacterLabel(
  characterId: string,
  { base, contextual }: NoteCharacterLabelSources,
): NoteCharacterLabel {
  const name = labelIn(base.options, characterId) ?? labelIn(contextual, characterId);
  if (name !== undefined) return { kind: "name", name };

  switch (base.status) {
    case "error":
      return { kind: "unknown" };
    case "loading":
      return { kind: "loading" };
    case "success":
      return { kind: "unavailable" };
    default:
      return assertNever(base.status);
  }
}

export function withSelectedFacetOptions({
  countsKnown,
  labelOf,
  options,
  selected,
}: WithSelectedFacetOptionsInput): FacetOption[] {
  const listed = new Set(options.map((option) => option.value));
  const contextual = options.map(({ count, label, value }) =>
    countsKnown && count !== undefined ? { count, label, value } : { label, value },
  );
  const missing = [...new Set(selected)]
    .filter((value) => !listed.has(value))
    .map((value) =>
      countsKnown ? { count: 0, label: labelOf(value), value } : { label: labelOf(value), value },
    );

  return [...contextual, ...missing];
}

function labelIn(options: readonly FacetOption[] | undefined, value: string): string | undefined {
  return options?.find((option) => option.value === value)?.label;
}
