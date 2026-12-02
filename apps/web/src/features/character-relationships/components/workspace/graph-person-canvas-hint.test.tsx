import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { GraphPersonCanvasHint } from "./graph-person-canvas-hint";

const hints = messages.relationships.workspace.hints;

describe("GraphPersonCanvasHint", () => {
  it("keeps an empty status region mounted while there is no hint", () => {
    renderWithProviders(
      <GraphPersonCanvasHint hint={null} onShowPrimaryLines={vi.fn()} railPosition="top-right" />,
    );

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("asks to select a character in a single status region", () => {
    renderWithProviders(
      <GraphPersonCanvasHint hint="select" onShowPrimaryLines={vi.fn()} railPosition="top-right" />,
    );

    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent(hints.select);
  });

  it("offers no switch to the main lines with the select hint", () => {
    renderWithProviders(
      <GraphPersonCanvasHint hint="select" onShowPrimaryLines={vi.fn()} railPosition="top-right" />,
    );

    expect(screen.queryByRole("button", { name: hints.showPrimary })).not.toBeInTheDocument();
  });

  it("leaves the crowded map text out of the select hint", () => {
    renderWithProviders(
      <GraphPersonCanvasHint hint="select" onShowPrimaryLines={vi.fn()} railPosition="top-right" />,
    );

    expect(screen.queryByText(hints.dense)).not.toBeInTheDocument();
  });

  it("says the map is crowded with the dense hint", () => {
    renderWithProviders(
      <GraphPersonCanvasHint hint="dense" onShowPrimaryLines={vi.fn()} railPosition="top-right" />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(hints.dense);
  });

  it("says the map is crowded before the main lines action on a compact canvas", () => {
    renderWithProviders(
      <GraphPersonCanvasHint
        hint="dense"
        onShowPrimaryLines={vi.fn()}
        railPosition="bottom-center"
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(`${hints.dense}${hints.showPrimary}`);
  });

  it.each(["top-right", "top-left", "bottom-center"] as const)(
    "switches to the main lines from the dense hint beside a %s control rail",
    async (railPosition) => {
      const onShowPrimaryLines = vi.fn();
      renderWithProviders(
        <GraphPersonCanvasHint
          hint="dense"
          onShowPrimaryLines={onShowPrimaryLines}
          railPosition={railPosition}
        />,
      );

      await userEvent.click(screen.getByRole("button", { name: hints.showPrimary }));

      expect(onShowPrimaryLines).toHaveBeenCalledOnce();
    },
  );

  it("announces a new hint in the status region that was already mounted", () => {
    const view = renderWithProviders(
      <GraphPersonCanvasHint hint={null} onShowPrimaryLines={vi.fn()} railPosition="top-right" />,
    );
    const statusBeforeHint = screen.getByRole("status");

    view.rerender(
      <GraphPersonCanvasHint hint="select" onShowPrimaryLines={vi.fn()} railPosition="top-right" />,
    );

    expect(screen.getByRole("status")).toBe(statusBeforeHint);
    expect(statusBeforeHint).toHaveTextContent(hints.select);
  });
});
