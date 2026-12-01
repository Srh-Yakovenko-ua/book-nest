import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { GraphNetworkViewPanel } from "./graph-network-view-panel";

const copy = messages.relationships.workspace.networkControls.view;
const notices = messages.relationships.workspace.notices;

function radioTitled(title: string): HTMLElement {
  return screen.getByRole("radio", { name: title });
}

function renderPanel(overrides: Partial<ComponentProps<typeof GraphNetworkViewPanel>> = {}) {
  renderWithProviders(
    <GraphNetworkViewPanel
      effective="group"
      isFallback={false}
      isImportanceUnknown={false}
      onChange={vi.fn()}
      requested="group"
      {...overrides}
    />,
  );
}

describe("GraphNetworkViewPanel", () => {
  it("offers the three map views in order, each with its description", () => {
    renderPanel();

    const group = screen.getByRole("radiogroup", { name: copy.title });
    const radios = within(group).getAllByRole("radio");
    expect(radios).toHaveLength(3);
    expect(radios[0]).toBe(radioTitled(copy.options.group.title));
    expect(radios[1]).toBe(radioTitled(copy.options.importance.title));
    expect(radios[2]).toBe(radioTitled(copy.options.components.title));
    expect(radios[0]).toHaveAccessibleDescription(copy.options.group.text);
    expect(radios[1]).toHaveAccessibleDescription(copy.options.importance.text);
    expect(radios[2]).toHaveAccessibleDescription(copy.options.components.text);
  });

  it.each([
    { requested: "group", title: copy.options.group.title },
    { requested: "importance", title: copy.options.importance.title },
    { requested: "components", title: copy.options.components.title },
  ] as const)("checks the $requested view the map asks for", ({ requested, title }) => {
    renderPanel({ effective: requested, requested });

    expect(radioTitled(title)).toBeChecked();
    expect(screen.getAllByRole("radio", { checked: true })).toHaveLength(1);
  });

  it("applies a chosen view at once, with no apply step", async () => {
    const onChange = vi.fn();
    renderPanel({ onChange });

    await userEvent.click(radioTitled(copy.options.importance.title));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("importance");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the effective view as the current one", () => {
    renderPanel({ effective: "components", requested: "components" });

    const current = screen.getByRole("region", { name: copy.current });
    expect(within(current).getByText(copy.options.components.title)).toBeInTheDocument();
  });

  it("keeps the asked group view checked and explains the fallback to linked characters", () => {
    renderPanel({ effective: "components", isFallback: true, requested: "group" });

    const current = screen.getByRole("region", { name: copy.current });
    expect(radioTitled(copy.options.group.title)).toBeChecked();
    expect(within(current).getByText(copy.options.components.title)).toBeInTheDocument();
    expect(within(current).getByText(notices.fallbackComponents)).toBeInTheDocument();
  });

  it("describes the view choice with the fallback to linked characters", () => {
    renderPanel({ effective: "components", isFallback: true, requested: "group" });

    expect(screen.getByRole("radiogroup", { name: copy.title })).toHaveAccessibleDescription(
      expect.stringContaining(notices.fallbackComponents),
    );
  });

  it("announces the fallback note through a polite live region", () => {
    renderPanel({ effective: "components", isFallback: true, requested: "group" });

    const withFallbackText = screen.getAllByText(
      (_, element) => element?.textContent === notices.fallbackComponents,
    );
    expect(withFallbackText.find((element) => element.hasAttribute("aria-live"))).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("explains no fallback while the map shows the view it asks for", () => {
    renderPanel({ effective: "group", requested: "group" });

    expect(screen.queryByText(notices.fallbackComponents)).not.toBeInTheDocument();
  });

  it("says the role in the story is set on no character", () => {
    renderPanel({ effective: "importance", isImportanceUnknown: true, requested: "importance" });

    const current = screen.getByRole("region", { name: copy.current });
    expect(within(current).getByText(notices.importanceUnknown)).toBeInTheDocument();
  });
});
