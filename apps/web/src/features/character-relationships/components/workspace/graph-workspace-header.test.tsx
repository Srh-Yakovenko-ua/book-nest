import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import { makeBookDetailsView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { GraphWorkspaceHeader } from "./graph-workspace-header";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

type HeaderHelpPanel = ComponentProps<typeof GraphWorkspaceHeader>["helpPanel"];

type HeaderParams = ComponentProps<typeof GraphWorkspaceHeader>["params"];

const copy = messages.relationships.workspace;

const helpCopy = copy.help;

const ANNOUNCED_ONLY = { ignore: "[aria-hidden='true'], script, style" } as const;

const HELP_IDS = { panel: "graph-person-help", trigger: "graph-person-help-trigger" } as const;

const PARAMS = {
  genealogy: { treeScope: "full", view: "tree" },
  network: { view: "network" },
  path: { path: true },
  person: { path: false, treeScope: "branch", view: "person" },
  tree: { view: "tree" },
} as const satisfies Record<string, Partial<HeaderParams>>;

function makeHelpPanel(overrides: Partial<HeaderHelpPanel> = {}): HeaderHelpPanel {
  return {
    isOpen: false,
    onToggle: vi.fn(),
    panelId: HELP_IDS.panel,
    triggerId: HELP_IDS.trigger,
    ...overrides,
  };
}

function renderHeader({
  helpPanel = makeHelpPanel(),
  params = {},
}: { helpPanel?: HeaderHelpPanel; params?: Partial<HeaderParams> } = {}) {
  renderWithProviders(
    <GraphWorkspaceHeader
      book={makeBookDetailsView()}
      helpPanel={helpPanel}
      params={{ ...PARAMS.person, ...params }}
    />,
  );
}

describe("GraphWorkspaceHeader help button", () => {
  it("offers the side panel help next to the title in the person view", () => {
    renderHeader();

    expect(screen.getByRole("button", { name: helpCopy.trigger })).toBeInTheDocument();
  });

  it.each([
    { expanded: "false", isOpen: false },
    { expanded: "true", isOpen: true },
  ])(
    "marks the help button expanded=$expanded while the help open state is $isOpen",
    ({ expanded, isOpen }) => {
      renderHeader({ helpPanel: makeHelpPanel({ isOpen }) });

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
    renderHeader({ helpPanel: makeHelpPanel({ onToggle }) });

    await userEvent.click(screen.getByRole("button", { name: helpCopy.trigger }));

    expect(onToggle).toHaveBeenCalledOnce();
  });
});

describe("GraphWorkspaceHeader tree help button", () => {
  const TREE_SCOPES = [
    { params: PARAMS.tree, view: "family branch" },
    { params: PARAMS.genealogy, view: "whole genealogy" },
  ] as const;

  it.each(TREE_SCOPES)(
    "toggles the side panel instead of opening a popover in the $view view",
    async ({ params }) => {
      const onToggle = vi.fn();
      renderHeader({ helpPanel: makeHelpPanel({ onToggle }), params });

      await userEvent.click(screen.getByRole("button", { name: helpCopy.trigger }));

      expect(onToggle).toHaveBeenCalledOnce();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );

  it.each(TREE_SCOPES)(
    "points the $view help button at the help panel it controls",
    ({ params }) => {
      renderHeader({ params });

      expect(screen.getByRole("button", { name: helpCopy.trigger })).toHaveAttribute(
        "aria-controls",
        HELP_IDS.panel,
      );
    },
  );

  it.each(
    TREE_SCOPES.flatMap((scope) => [
      { ...scope, expanded: "false", isOpen: false },
      { ...scope, expanded: "true", isOpen: true },
    ]),
  )(
    "marks the $view help button expanded=$expanded while the help open state is $isOpen",
    ({ expanded, isOpen, params }) => {
      renderHeader({ helpPanel: makeHelpPanel({ isOpen }), params });

      expect(screen.getByRole("button", { name: helpCopy.trigger })).toHaveAttribute(
        "aria-expanded",
        expanded,
      );
    },
  );

  it.each(TREE_SCOPES)(
    "puts the trigger id on the $view help button so the focus can return there",
    ({ params }) => {
      renderHeader({ params });

      expect(screen.getByRole("button", { name: helpCopy.trigger })).toHaveAttribute(
        "id",
        HELP_IDS.trigger,
      );
    },
  );
});

describe("GraphWorkspaceHeader title row", () => {
  it.each<{ params: Partial<HeaderParams>; view: string }>([
    { params: PARAMS.person, view: "person" },
    { params: PARAMS.tree, view: "family branch" },
    { params: PARAMS.genealogy, view: "whole genealogy" },
    { params: PARAMS.network, view: "network" },
    { params: PARAMS.path, view: "path" },
  ])("titles the $view view with the map heading", ({ params }) => {
    renderHeader({ params });

    expect(screen.getByRole("heading", { level: 1, name: copy.header.title })).toBeInTheDocument();
  });

  it.each<{ announced: string; hidden: string[]; params: Partial<HeaderParams>; view: string }>([
    {
      announced: copy.header.lead.person,
      hidden: [copy.header.lead.tree, copy.header.lead.network],
      params: PARAMS.person,
      view: "person",
    },
    {
      announced: copy.header.lead.tree,
      hidden: [copy.header.lead.person, copy.header.lead.network],
      params: PARAMS.tree,
      view: "family branch",
    },
    {
      announced: copy.header.lead.tree,
      hidden: [copy.header.lead.person, copy.header.lead.network],
      params: PARAMS.genealogy,
      view: "whole genealogy",
    },
    {
      announced: copy.header.lead.network,
      hidden: [copy.header.lead.person, copy.header.lead.tree],
      params: PARAMS.network,
      view: "network",
    },
    {
      announced: copy.header.lead.network,
      hidden: [copy.header.lead.person, copy.header.lead.tree],
      params: { path: true, view: "network" },
      view: "path over the network",
    },
  ])("announces only the $view lead under the title", ({ announced, hidden, params }) => {
    renderHeader({ params });

    expect(screen.getByText(announced, ANNOUNCED_ONLY)).toBeInTheDocument();
    for (const lead of hidden) {
      expect(screen.queryByText(lead, ANNOUNCED_ONLY)).not.toBeInTheDocument();
    }
  });

  it("keeps the leads of the other views laid out so the header height does not change between views", () => {
    renderHeader();

    expect(screen.getByText(copy.header.lead.tree)).toBeInTheDocument();
    expect(screen.getByText(copy.header.lead.network)).toBeInTheDocument();
  });
});

describe("GraphWorkspaceHeader map help popover", () => {
  it.each<{ lines: string[]; params: Partial<HeaderParams>; view: string }>([
    {
      lines: [helpCopy.depth, helpCopy.filters, helpCopy.click, helpCopy.spoilers],
      params: PARAMS.network,
      view: "network",
    },
    {
      lines: [helpCopy.panel.steps.path.text, helpCopy.spoilers],
      params: PARAMS.path,
      view: "path over the person view",
    },
    {
      lines: [helpCopy.panel.steps.path.text, helpCopy.spoilers],
      params: { path: true, treeScope: "full", view: "tree" },
      view: "path over the whole genealogy",
    },
  ])("opens the $view help from the button next to the title", async ({ lines, params }) => {
    renderHeader({ params });

    await userEvent.click(screen.getByRole("button", { name: helpCopy.trigger }));

    const help = await screen.findByRole("dialog", { name: helpCopy.title });
    for (const line of lines) {
      expect(within(help).getByText(line)).toBeInTheDocument();
    }
  });

  it("opens the popover instead of toggling the side panel in path mode over the person view", async () => {
    const onToggle = vi.fn();
    renderHeader({ helpPanel: makeHelpPanel({ onToggle }), params: PARAMS.path });

    await userEvent.click(screen.getByRole("button", { name: helpCopy.trigger }));

    await screen.findByRole("dialog", { name: helpCopy.title });
    expect(onToggle).not.toHaveBeenCalled();
  });
});
