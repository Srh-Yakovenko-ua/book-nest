import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import { makeBookDetailsView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { GraphWorkspaceHeader } from "./graph-workspace-header";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

type HeaderHelp = NonNullable<ComponentProps<typeof GraphWorkspaceHeader>["help"]>;

const helpCopy = messages.relationships.workspace.help;

const HELP_IDS = { panel: "graph-person-help", trigger: "graph-person-help-trigger" } as const;

function makeHelp(overrides: Partial<HeaderHelp> = {}): HeaderHelp {
  return {
    isOpen: false,
    onToggle: vi.fn(),
    panelId: HELP_IDS.panel,
    triggerId: HELP_IDS.trigger,
    ...overrides,
  };
}

function renderHeader(
  overrides: Partial<Pick<ComponentProps<typeof GraphWorkspaceHeader>, "decorated" | "help">> = {},
) {
  renderWithProviders(
    <GraphWorkspaceHeader
      book={makeBookDetailsView()}
      decorated
      help={makeHelp()}
      {...overrides}
    />,
  );
}

describe("GraphWorkspaceHeader help button", () => {
  it("offers the map help next to the title of the decorated header", () => {
    renderHeader();

    expect(screen.getByRole("button", { name: helpCopy.trigger })).toBeInTheDocument();
  });

  it("leaves the help button out while the view has no help to show", () => {
    renderHeader({ help: null });

    expect(screen.queryByRole("button", { name: helpCopy.trigger })).not.toBeInTheDocument();
  });

  it("leaves the help button out of the plain header", () => {
    renderHeader({ decorated: false });

    expect(screen.queryByRole("button", { name: helpCopy.trigger })).not.toBeInTheDocument();
  });

  it.each([
    { expanded: "false", isOpen: false },
    { expanded: "true", isOpen: true },
  ])(
    "marks the help button expanded=$expanded while the help open state is $isOpen",
    ({ expanded, isOpen }) => {
      renderHeader({ help: makeHelp({ isOpen }) });

      expect(screen.getByRole("button", { name: helpCopy.trigger })).toHaveAttribute(
        "aria-expanded",
        expanded,
      );
    },
  );

  it("points the help button at the help panel it controls", () => {
    renderHeader();

    expect(screen.getByRole("button", { name: helpCopy.trigger })).toHaveAttribute(
      "aria-controls",
      HELP_IDS.panel,
    );
  });

  it("puts the trigger id on the help button so the focus can return there", () => {
    renderHeader();

    expect(screen.getByRole("button", { name: helpCopy.trigger })).toHaveAttribute(
      "id",
      HELP_IDS.trigger,
    );
  });

  it("toggles the help from its button", async () => {
    const onToggle = vi.fn();
    renderHeader({ help: makeHelp({ onToggle }) });

    await userEvent.click(screen.getByRole("button", { name: helpCopy.trigger }));

    expect(onToggle).toHaveBeenCalledOnce();
  });
});
