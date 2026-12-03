import type { Nullable } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type { GraphPersonHintView } from "../../model/workspace/graph-person-hint-view";

import { GraphPersonCanvasHint } from "./graph-person-canvas-hint";

const hints = messages.relationships.workspace.hints;

const DENSE_HINT: GraphPersonHintView = { kind: "dense" };

function showHint(hint: Nullable<GraphPersonHintView>) {
  const onDismiss = vi.fn();
  const onShowPrimaryLines = vi.fn();
  const view = renderWithProviders(
    <GraphPersonCanvasHint
      hint={hint}
      onDismiss={onDismiss}
      onShowPrimaryLines={onShowPrimaryLines}
      railPosition="top-right"
    />,
  );
  return { onDismiss, onShowPrimaryLines, view };
}

describe("GraphPersonCanvasHint", () => {
  it("keeps an empty status region mounted while there is no hint", () => {
    showHint(null);

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("announces a new hint in the status region that was already mounted", () => {
    const { view } = showHint(null);
    const statusBeforeHint = screen.getByRole("status");

    view.rerender(
      <GraphPersonCanvasHint
        hint={{ kind: "select", target: "another" }}
        onDismiss={vi.fn()}
        onShowPrimaryLines={vi.fn()}
        railPosition="top-right"
      />,
    );

    expect(screen.getByRole("status")).toBe(statusBeforeHint);
    expect(statusBeforeHint).toHaveTextContent(hints.select.another);
  });

  it("says the map is crowded with the dense hint", () => {
    showHint(DENSE_HINT);

    expect(screen.getByRole("status")).toHaveTextContent(
      `${hints.dense.title}${hints.dense.description}`,
    );
  });

  it("switches to the main lines from the dense hint", async () => {
    const { onShowPrimaryLines } = showHint(DENSE_HINT);

    await userEvent.click(screen.getByRole("button", { name: hints.showPrimary }));

    expect(onShowPrimaryLines).toHaveBeenCalledOnce();
  });

  it.each([
    { hidden: hints.select.any, shown: hints.select.another, target: "another" },
    { hidden: hints.select.another, shown: hints.select.any, target: "any" },
  ] as const)("asks to select $target character", ({ hidden, shown, target }) => {
    showHint({ kind: "select", target });

    expect(screen.getByRole("status")).toHaveTextContent(shown);
    expect(screen.getByRole("status")).not.toHaveTextContent(hidden);
  });

  it("offers no switch to the main lines with the select hint", () => {
    showHint({ kind: "select", target: "any" });

    expect(screen.queryByRole("button", { name: hints.showPrimary })).not.toBeInTheDocument();
  });

  it("leaves the crowded map text out of the select hint", () => {
    showHint({ kind: "select", target: "any" });

    expect(screen.getByRole("status")).not.toHaveTextContent(hints.dense.title);
    expect(screen.getByRole("status")).not.toHaveTextContent(hints.dense.description);
  });

  it.each([
    { hint: DENSE_HINT, kind: "dense" },
    { hint: { kind: "select", target: "another" }, kind: "select" },
  ] as const)("gives the $kind hint a single close button", ({ hint }) => {
    showHint(hint);

    expect(screen.getAllByRole("button", { name: hints.dismiss })).toHaveLength(1);
  });

  it.each([
    { hint: DENSE_HINT, kind: "dense" },
    { hint: { kind: "select", target: "another" }, kind: "select" },
  ] as const)("dismisses the $kind hint from its close button", async ({ hint, kind }) => {
    const { onDismiss } = showHint(hint);

    await userEvent.click(screen.getByRole("button", { name: hints.dismiss }));

    expect(onDismiss).toHaveBeenCalledExactlyOnceWith(kind);
  });

  it("keeps all lines shown when the dense hint is closed", async () => {
    const { onShowPrimaryLines } = showHint(DENSE_HINT);

    await userEvent.click(screen.getByRole("button", { name: hints.dismiss }));

    expect(onShowPrimaryLines).not.toHaveBeenCalled();
  });
});
