import { describe, expect, it } from "vitest";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { useTooltipPressToggle } from "./use-tooltip-press-toggle";

const HINT = { content: "The whole book title", trigger: "Show the whole title" } as const;

function hintTrigger(): HTMLElement {
  return screen.getByRole("button", { name: HINT.trigger });
}

function PressToggleHint() {
  const hint = useTooltipPressToggle();
  return (
    <Tooltip {...hint.root}>
      <TooltipTrigger asChild>
        <button type="button" {...hint.trigger}>
          {HINT.trigger}
        </button>
      </TooltipTrigger>
      <TooltipContent>{HINT.content}</TooltipContent>
    </Tooltip>
  );
}

async function tapHint() {
  await userEvent.pointer({ keys: "[TouchA]", target: hintTrigger() });
}

describe("useTooltipPressToggle", () => {
  it("opens the hint on a press and keeps it open through the click that ends the press", async () => {
    renderWithProviders(<PressToggleHint />);

    await userEvent.click(hintTrigger());

    expect(await screen.findByRole("tooltip")).toHaveTextContent(HINT.content);
  });

  it("closes the open hint on the next press instead of opening it again on its click", async () => {
    renderWithProviders(<PressToggleHint />);
    await userEvent.click(hintTrigger());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(HINT.content);

    await userEvent.click(hintTrigger());

    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("opens the hint again on the press after the one that closed it", async () => {
    renderWithProviders(<PressToggleHint />);
    await userEvent.click(hintTrigger());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(HINT.content);
    await userEvent.click(hintTrigger());
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());

    await userEvent.click(hintTrigger());

    expect(await screen.findByRole("tooltip")).toHaveTextContent(HINT.content);
  });

  it("keeps the hint that hover opened through a press and closes it on the press after", async () => {
    renderWithProviders(<PressToggleHint />);
    await userEvent.hover(hintTrigger());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(HINT.content);

    await userEvent.click(hintTrigger());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(HINT.content);
    await userEvent.click(hintTrigger());

    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("opens the hint on a tap and closes it on the next tap of a touch screen", async () => {
    renderWithProviders(<PressToggleHint />);
    await tapHint();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(HINT.content);

    await tapHint();

    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it.each([
    { key: "{Enter}", name: "Enter" },
    { key: " ", name: "Space" },
  ])("hides and shows the hint of the focused trigger with $name", async ({ key }) => {
    renderWithProviders(<PressToggleHint />);
    await userEvent.tab();
    expect(hintTrigger()).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(HINT.content);

    await userEvent.keyboard(key);
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
    await userEvent.keyboard(key);

    expect(await screen.findByRole("tooltip")).toHaveTextContent(HINT.content);
  });
});
