import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { GraphPersonBranchToggle } from "./graph-person-branch-toggle";

const translateNode = createTranslator({
  locale: "uk",
  messages,
  namespace: "relationships.workspace.node",
});

const NAME = "Daemon Targaryen";

const COLLAPSE_LABEL = translateNode("collapse", { name: NAME });

const EXPAND_LABEL = translateNode("expand", { name: NAME });

const STATES = [
  {
    count: 3,
    expanded: true,
    hint: translateNode("collapseHint", { count: 3 }),
    label: COLLAPSE_LABEL,
    state: "expanded",
  },
  {
    count: 1,
    expanded: false,
    hint: translateNode("expandHint", { count: 1 }),
    label: EXPAND_LABEL,
    state: "collapsed",
  },
] as const;

describe("GraphPersonBranchToggle", () => {
  it.each(STATES)(
    "names the button after the character and the action, without the count, while the branch is $state",
    ({ count, expanded, label }) => {
      renderWithProviders(
        <GraphPersonBranchToggle
          count={count}
          expanded={expanded}
          name={NAME}
          onToggle={vi.fn()}
        />,
      );

      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    },
  );

  it.each(STATES)(
    "shows the action hint with $count characters on hover while the branch is $state",
    async ({ count, expanded, hint, label }) => {
      renderWithProviders(
        <GraphPersonBranchToggle
          count={count}
          expanded={expanded}
          name={NAME}
          onToggle={vi.fn()}
        />,
      );

      await userEvent.hover(screen.getByRole("button", { name: label }));

      expect(await screen.findByRole("tooltip")).toHaveTextContent(hint);
    },
  );

  it.each(STATES)(
    "shows the action hint with $count characters on keyboard focus while the branch is $state",
    async ({ count, expanded, hint }) => {
      renderWithProviders(
        <GraphPersonBranchToggle
          count={count}
          expanded={expanded}
          name={NAME}
          onToggle={vi.fn()}
        />,
      );

      await userEvent.tab();

      expect(await screen.findByRole("tooltip")).toHaveTextContent(hint);
    },
  );

  it("toggles the branch once per click", async () => {
    const onToggle = vi.fn();
    renderWithProviders(
      <GraphPersonBranchToggle count={3} expanded name={NAME} onToggle={onToggle} />,
    );

    await userEvent.click(screen.getByRole("button", { name: COLLAPSE_LABEL }));

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("keeps the click from reaching the character node around it", async () => {
    const onNodeClick = vi.fn();
    renderWithProviders(
      <div onClick={onNodeClick} role="presentation">
        <GraphPersonBranchToggle count={3} expanded name={NAME} onToggle={vi.fn()} />
      </div>,
    );

    await userEvent.click(screen.getByRole("button", { name: COLLAPSE_LABEL }));

    expect(onNodeClick).not.toHaveBeenCalled();
  });

  it("renames the button from collapse to expand once the branch folds", () => {
    const view = renderWithProviders(
      <GraphPersonBranchToggle count={3} expanded name={NAME} onToggle={vi.fn()} />,
    );

    view.rerender(
      <GraphPersonBranchToggle count={3} expanded={false} name={NAME} onToggle={vi.fn()} />,
    );

    expect(screen.getByRole("button", { name: EXPAND_LABEL })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: COLLAPSE_LABEL })).not.toBeInTheDocument();
  });
});
