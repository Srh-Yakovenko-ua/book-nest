import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { GraphConnection } from "./graph-connections";
import type { GraphPersonDismissedHints } from "./graph-person-hint-view";
import type { GraphPersonHint } from "./graph-person-notices";

import {
  dismissGraphPersonHint,
  NO_DISMISSED_PERSON_HINTS,
  toGraphPersonHintScope,
  toGraphPersonHintView,
} from "./graph-person-hint-view";

type Line = Pick<GraphConnection, "sourceId" | "targetId">;

const ROOT = "root";

const SCOPE = toGraphPersonHintScope({ bookId: "book-1", rootId: ROOT });

const LINES = {
  aroundCentre: [{ sourceId: "anna", targetId: "boris" }],
  fromCentre: [{ sourceId: ROOT, targetId: "anna" }],
  none: [],
  toCentre: [{ sourceId: "boris", targetId: ROOT }],
} satisfies Record<string, Line[]>;

describe("toGraphPersonHintScope", () => {
  it("scopes a dismissal to the book and the centre character", () => {
    expect(toGraphPersonHintScope({ bookId: "book-1", rootId: "anna" })).toBe("book-1:anna");
  });
});

describe("dismissGraphPersonHint", () => {
  it("records the dismissal of one hint and leaves the other as it was", () => {
    const dismissed = dismissGraphPersonHint({
      dismissed: { dense: "book-0:root", select: null },
      hint: "select",
      scope: SCOPE,
    });

    expect(dismissed).toEqual({ dense: "book-0:root", select: "book-1:root" });
  });
});

describe("toGraphPersonHintView", () => {
  it("shows the dense hint while it is not dismissed", () => {
    expect(hintViewOf({ hint: "dense", lineConnections: LINES.fromCentre })).toEqual({
      kind: "dense",
    });
  });

  it.each([
    { label: "starts at", lineConnections: LINES.fromCentre },
    { label: "ends at", lineConnections: LINES.toCentre },
  ])(
    "asks to select another character when a drawn line $label the centre",
    ({ lineConnections }) => {
      expect(hintViewOf({ hint: "select", lineConnections })).toEqual({
        kind: "select",
        target: "another",
      });
    },
  );

  it.each([
    { label: "no lines are drawn", lineConnections: LINES.none },
    { label: "no drawn line touches the centre", lineConnections: LINES.aroundCentre },
  ])("asks to select any character when $label", ({ lineConnections }) => {
    expect(hintViewOf({ hint: "select", lineConnections })).toEqual({
      kind: "select",
      target: "any",
    });
  });

  it("shows nothing when no hint applies", () => {
    expect(hintViewOf({ hint: null, lineConnections: LINES.fromCentre })).toBeNull();
  });

  it.each<{ hint: GraphPersonHint; label: string; lineConnections: readonly Line[] }>([
    { hint: "dense", label: "no lines", lineConnections: LINES.none },
    { hint: "dense", label: "lines from the centre", lineConnections: LINES.fromCentre },
    { hint: "select", label: "no lines", lineConnections: LINES.none },
    { hint: "select", label: "lines from the centre", lineConnections: LINES.fromCentre },
    { hint: "select", label: "lines around the centre", lineConnections: LINES.aroundCentre },
  ])(
    "keeps the $hint hint dismissed for this book and centre hidden with $label",
    ({ hint, lineConnections }) => {
      const dismissed = dismissedIn({ hint, scope: SCOPE });

      expect(hintViewOf({ dismissed, hint, lineConnections })).toBeNull();
    },
  );

  it("keeps the select hint after only the dense hint is dismissed", () => {
    const dismissed = dismissedIn({ hint: "dense", scope: SCOPE });

    expect(hintViewOf({ dismissed, hint: "select", lineConnections: LINES.none })).toEqual({
      kind: "select",
      target: "any",
    });
  });

  it("keeps the dense hint after only the select hint is dismissed", () => {
    const dismissed = dismissedIn({ hint: "select", scope: SCOPE });

    expect(hintViewOf({ dismissed, hint: "dense", lineConnections: LINES.none })).toEqual({
      kind: "dense",
    });
  });

  it("shows a dismissed hint again in another book", () => {
    const dismissed = dismissedIn({ hint: "select", scope: SCOPE });

    const view = hintViewOf({
      dismissed,
      hint: "select",
      lineConnections: LINES.none,
      scope: toGraphPersonHintScope({ bookId: "book-2", rootId: ROOT }),
    });

    expect(view).toEqual({ kind: "select", target: "any" });
  });

  it("shows a dismissed hint again around another centre character", () => {
    const dismissed = dismissedIn({ hint: "dense", scope: SCOPE });

    const view = hintViewOf({
      dismissed,
      hint: "dense",
      lineConnections: LINES.none,
      rootId: "anna",
      scope: toGraphPersonHintScope({ bookId: "book-1", rootId: "anna" }),
    });

    expect(view).toEqual({ kind: "dense" });
  });
});

function dismissedIn({
  hint,
  scope,
}: {
  hint: GraphPersonHint;
  scope: string;
}): GraphPersonDismissedHints {
  return dismissGraphPersonHint({ dismissed: NO_DISMISSED_PERSON_HINTS, hint, scope });
}

function hintViewOf({
  dismissed = NO_DISMISSED_PERSON_HINTS,
  hint,
  lineConnections,
  rootId = ROOT,
  scope = SCOPE,
}: {
  dismissed?: GraphPersonDismissedHints;
  hint: Nullable<GraphPersonHint>;
  lineConnections: readonly Line[];
  rootId?: string;
  scope?: string;
}) {
  return toGraphPersonHintView({ dismissed, hint, lineConnections, rootId, scope });
}
