import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import type { GraphNetworkPanels } from "./graph-network-panel";

import { makeRelationshipGraph } from "../../model/relationships.fixtures";
import { buildNetworkIndex } from "../../model/workspace/graph-network-index";
import { GraphNetworkPanel } from "./graph-network-panel";

const copy = {
  controls: messages.relationships.workspace.networkControls,
  panel: messages.relationships.workspace.panel,
};

function makePanels(overrides: Partial<GraphNetworkPanels> = {}): GraphNetworkPanels {
  return {
    active: null,
    onClose: vi.fn(),
    onGroupingChange: vi.fn(),
    onOpen: vi.fn(),
    onRestoreFocus: vi.fn(),
    requestedGrouping: "group",
    ...overrides,
  };
}

function renderPanel(overrides: Partial<ComponentProps<typeof GraphNetworkPanel>> = {}) {
  renderWithProviders(
    <GraphNetworkPanel
      bookId="b0b0b0b0-0000-4000-8000-000000000000"
      focusBucketId={null}
      hasSelection={false}
      index={buildNetworkIndex({ graph: makeRelationshipGraph(), grouping: "group" })}
      isCharacterOnMap={() => true}
      isConnectionOnMap={() => true}
      labelOf={(bucket) => bucket.key}
      onClose={vi.fn()}
      onExplore={vi.fn()}
      onExploreAround={vi.fn()}
      onFindPath={vi.fn()}
      onFocusOnMap={vi.fn()}
      onGroupTab={vi.fn()}
      onOpenAggregate={vi.fn()}
      onOpenConnection={vi.fn()}
      onOpenGroup={vi.fn()}
      onOpenGroupMap={vi.fn()}
      onOpenTree={vi.fn()}
      onPickCharacter={vi.fn()}
      onRestoreFocus={vi.fn()}
      panels={makePanels()}
      reader={{ currentPage: 120, finishedAt: null, readingStatus: "reading" }}
      relationshipActions={{}}
      view={null}
      visibleConnectionIds={new Set()}
      widthClass="wide"
      {...overrides}
    />,
  );
}

describe("GraphNetworkPanel side panels", () => {
  it("titles the map view panel and offers the views inside", () => {
    renderPanel({ view: { kind: "view" } });

    const panel = screen.getByRole("complementary", { name: copy.controls.view.title });
    expect(
      within(panel).getByRole("radiogroup", { name: copy.controls.view.title }),
    ).toBeInTheDocument();
  });

  it("titles the help panel after how the map works", () => {
    renderPanel({ view: { kind: "help" } });

    const panel = screen.getByRole("complementary", { name: copy.controls.help.title });
    expect(
      within(panel).getByRole("heading", { level: 2, name: copy.controls.help.title }),
    ).toBeInTheDocument();
  });

  it("closes only the side panel from its close button and keeps the details", async () => {
    const onClose = vi.fn();
    const panels = makePanels({ active: "view" });
    renderPanel({ onClose, panels, view: { kind: "view" } });

    await userEvent.click(screen.getByRole("button", { name: copy.controls.view.close }));

    expect(panels.onClose).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([
    { close: copy.controls.view.close, kind: "view" },
    { close: copy.controls.help.close, kind: "help" },
  ] as const)("names the close button of the $kind panel after that panel", ({ close, kind }) => {
    renderPanel({ panels: makePanels({ active: kind }), view: { kind } });

    expect(screen.getByRole("button", { name: close })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.panel.close })).not.toBeInTheDocument();
  });

  it("shows nothing while no panel is open", () => {
    renderPanel({ view: null });

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });
});
