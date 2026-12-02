import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GraphPersonHint } from "./graph-person-notices";
import type { GraphWorkspaceParams } from "./graph-workspace-params";

import { toGraphPersonHint } from "./graph-person-notices";

describe("toGraphPersonHint", () => {
  it.each<{
    hasSelection: boolean;
    hint: Nullable<GraphPersonHint>;
    isDense: boolean;
    label: string;
    lines: GraphWorkspaceParams["lines"];
    personMode: GraphWorkspaceParams["personMode"];
  }>([
    {
      hasSelection: false,
      hint: "dense",
      isDense: true,
      label: "shows the dense hint on a crowded map with all lines",
      lines: "all",
      personMode: "map",
    },
    {
      hasSelection: true,
      hint: "dense",
      isDense: true,
      label: "keeps the dense hint on a crowded map with all lines while a character is selected",
      lines: "all",
      personMode: "map",
    },
    {
      hasSelection: false,
      hint: null,
      isDense: false,
      label: "shows no hint with all lines when the map is not crowded",
      lines: "all",
      personMode: "map",
    },
    {
      hasSelection: false,
      hint: "select",
      isDense: false,
      label: "asks to select a character on the main lines while nothing is selected",
      lines: "primary",
      personMode: "map",
    },
    {
      hasSelection: false,
      hint: "select",
      isDense: true,
      label: "asks to select a character on the main lines even on a crowded map",
      lines: "primary",
      personMode: "map",
    },
    {
      hasSelection: true,
      hint: null,
      isDense: true,
      label: "shows no hint on the main lines once a character is selected",
      lines: "primary",
      personMode: "map",
    },
    {
      hasSelection: false,
      hint: null,
      isDense: true,
      label: "shows no dense hint in list mode",
      lines: "all",
      personMode: "list",
    },
    {
      hasSelection: false,
      hint: null,
      isDense: false,
      label: "shows no select hint in list mode",
      lines: "primary",
      personMode: "list",
    },
  ])("$label", ({ hasSelection, hint, isDense, lines, personMode }) => {
    expect(toGraphPersonHint({ hasSelection, isDense, lines, personMode })).toBe(hint);
  });
});
