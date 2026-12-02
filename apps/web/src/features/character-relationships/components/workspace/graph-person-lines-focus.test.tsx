import { createTranslator } from "next-intl";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen } from "@/test-utils";

import { focusGraphPersonLinesControl } from "./graph-person-lines-focus";
import { GraphPersonLinesMenu } from "./graph-person-lines-menu";
import { GraphPersonLinesSwitch } from "./graph-person-lines-switch";

const copy = messages.relationships.workspace.personLines;

const translate = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.personLines",
});

describe("focusGraphPersonLinesControl", () => {
  it.each([
    { shown: "all", target: "primary" },
    { shown: "primary", target: "all" },
  ] as const)(
    "focuses the $target option of the lines switch while the map shows $shown",
    ({ shown, target }) => {
      renderWithProviders(
        <GraphPersonLinesSwitch actions={{ setPersonLines: vi.fn() }} params={{ lines: shown }} />,
      );

      act(() => focusGraphPersonLinesControl(target));

      expect(screen.getByRole("radio", { name: copy[target] })).toHaveFocus();
    },
  );

  it("focuses the lines menu trigger on a compact toolbar", () => {
    renderWithProviders(
      <GraphPersonLinesMenu actions={{ setPersonLines: vi.fn() }} params={{ lines: "all" }} />,
    );

    act(() => focusGraphPersonLinesControl("primary"));

    expect(
      screen.getByRole("button", { name: translate("trigger", { lines: copy.all }) }),
    ).toHaveFocus();
  });

  it("does nothing when no lines control is on the page", () => {
    expect(() => focusGraphPersonLinesControl("primary")).not.toThrow();
  });
});
