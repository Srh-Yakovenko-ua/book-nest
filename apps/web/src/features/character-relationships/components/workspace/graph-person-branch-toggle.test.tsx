import { createTranslator } from "next-intl";
import { createRef, useRef } from "react";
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

const COLLAPSE_LABEL = translateNode("collapse", { count: 3, name: NAME });

const EXPAND_LABEL = translateNode("expand", { count: 1, name: NAME });

const EMPTY_BRANCH_LABEL = translateNode("expand", { count: 0, name: NAME });

const OTHER_NAME = "Rhaenyra Targaryen";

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

function ToggleBesideCharacter({ showToggle }: { showToggle: boolean }) {
  const character = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button ref={character} type="button">
        {NAME}
      </button>
      <button type="button">{OTHER_NAME}</button>
      {showToggle ? (
        <GraphPersonBranchToggle
          count={0}
          expanded={false}
          focusFallback={character}
          name={NAME}
          onToggle={vi.fn()}
          revealed={false}
        />
      ) : null}
    </>
  );
}

describe("GraphPersonBranchToggle", () => {
  it.each(STATES)(
    "names the button after the action, the character and the $count characters while the branch is $state",
    ({ count, expanded, label }) => {
      renderWithProviders(
        <GraphPersonBranchToggle
          count={count}
          expanded={expanded}
          focusFallback={createRef<HTMLElement>()}
          name={NAME}
          onToggle={vi.fn()}
          revealed={false}
        />,
      );

      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    },
  );

  it.each([1, 2, 5])("names the %i characters an expand would add in the label", (count) => {
    renderWithProviders(
      <GraphPersonBranchToggle
        count={count}
        expanded={false}
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={vi.fn()}
        revealed={false}
      />,
    );

    expect(
      screen.getByRole("button", { name: translateNode("expand", { count, name: NAME }) }),
    ).toBeInTheDocument();
  });

  it("badges a collapsed branch with the number of characters an expand would add", () => {
    renderWithProviders(
      <GraphPersonBranchToggle
        count={4}
        expanded={false}
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={vi.fn()}
        revealed={false}
      />,
    );

    expect(
      screen.getByRole("button", { name: translateNode("expand", { count: 4, name: NAME }) }),
    ).toHaveTextContent(translateNode("badge", { count: 4 }));
  });

  it("shows no +0 badge on a collapsed branch whose characters stay on the map", () => {
    renderWithProviders(
      <GraphPersonBranchToggle
        count={0}
        expanded={false}
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={vi.fn()}
        revealed={false}
      />,
    );

    expect(
      screen.getByRole("button", { name: translateNode("expand", { count: 0, name: NAME }) }),
    ).not.toHaveTextContent(/\S/);
  });

  it("still expands a collapsed branch whose characters stay on the map", async () => {
    const onToggle = vi.fn();
    renderWithProviders(
      <GraphPersonBranchToggle
        count={0}
        expanded={false}
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={onToggle}
        revealed={false}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: translateNode("expand", { count: 0, name: NAME }) }),
    );

    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("shows no count badge on an expanded branch", () => {
    renderWithProviders(
      <GraphPersonBranchToggle
        count={3}
        expanded
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={vi.fn()}
        revealed
      />,
    );

    expect(screen.getByRole("button", { name: COLLAPSE_LABEL })).not.toHaveTextContent(/\S/);
  });

  it.each(STATES)(
    "shows the action hint with $count characters on hover while the branch is $state",
    async ({ count, expanded, hint, label }) => {
      renderWithProviders(
        <GraphPersonBranchToggle
          count={count}
          expanded={expanded}
          focusFallback={createRef<HTMLElement>()}
          name={NAME}
          onToggle={vi.fn()}
          revealed={false}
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
          focusFallback={createRef<HTMLElement>()}
          name={NAME}
          onToggle={vi.fn()}
          revealed={false}
        />,
      );

      await userEvent.tab();

      expect(await screen.findByRole("tooltip")).toHaveTextContent(hint);
    },
  );

  it("toggles the branch once per click", async () => {
    const onToggle = vi.fn();
    renderWithProviders(
      <GraphPersonBranchToggle
        count={3}
        expanded
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={onToggle}
        revealed={false}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: COLLAPSE_LABEL }));

    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("keeps the click from reaching the character node around it", async () => {
    const onNodeClick = vi.fn();
    renderWithProviders(
      <div onClick={onNodeClick} role="presentation">
        <GraphPersonBranchToggle
          count={3}
          expanded
          focusFallback={createRef<HTMLElement>()}
          name={NAME}
          onToggle={vi.fn()}
          revealed={false}
        />
      </div>,
    );

    await userEvent.click(screen.getByRole("button", { name: COLLAPSE_LABEL }));

    expect(onNodeClick).not.toHaveBeenCalled();
  });

  it("lets pointer events pass through a hidden expanded toggle", () => {
    renderWithProviders(
      <GraphPersonBranchToggle
        count={3}
        expanded
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={vi.fn()}
        revealed={false}
      />,
    );

    expect(screen.getByRole("button", { name: COLLAPSE_LABEL })).toHaveClass("pointer-events-none");
  });

  it("takes pointer events on an expanded toggle once it is revealed", () => {
    renderWithProviders(
      <GraphPersonBranchToggle
        count={3}
        expanded
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={vi.fn()}
        revealed
      />,
    );

    const toggle = screen.getByRole("button", { name: COLLAPSE_LABEL });
    expect(toggle).toHaveClass("pointer-events-auto");
    expect(toggle).not.toHaveClass("pointer-events-none");
  });

  it("takes pointer events on a collapsed toggle that is not revealed", () => {
    renderWithProviders(
      <GraphPersonBranchToggle
        count={1}
        expanded={false}
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={vi.fn()}
        revealed={false}
      />,
    );

    expect(screen.getByRole("button", { name: EXPAND_LABEL })).not.toHaveClass(
      "pointer-events-none",
    );
  });

  it("renames the button from collapse to expand once the branch folds", () => {
    const view = renderWithProviders(
      <GraphPersonBranchToggle
        count={3}
        expanded
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={vi.fn()}
        revealed
      />,
    );

    view.rerender(
      <GraphPersonBranchToggle
        count={3}
        expanded={false}
        focusFallback={createRef<HTMLElement>()}
        name={NAME}
        onToggle={vi.fn()}
        revealed={false}
      />,
    );

    expect(
      screen.getByRole("button", { name: translateNode("expand", { count: 3, name: NAME }) }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: COLLAPSE_LABEL })).not.toBeInTheDocument();
  });

  it("hands the focus to the character when the focused toggle leaves the map", async () => {
    const view = renderWithProviders(<ToggleBesideCharacter showToggle />);
    await userEvent.click(screen.getByRole("button", { name: EMPTY_BRANCH_LABEL }));

    view.rerender(<ToggleBesideCharacter showToggle={false} />);

    expect(screen.getByRole("button", { name: NAME })).toHaveFocus();
  });

  it("leaves the focus where it was when an unfocused toggle leaves the map", async () => {
    const view = renderWithProviders(<ToggleBesideCharacter showToggle />);
    await userEvent.click(screen.getByRole("button", { name: OTHER_NAME }));

    view.rerender(<ToggleBesideCharacter showToggle={false} />);

    expect(screen.getByRole("button", { name: OTHER_NAME })).toHaveFocus();
  });
});
