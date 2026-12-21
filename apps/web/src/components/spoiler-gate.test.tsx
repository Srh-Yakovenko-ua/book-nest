import { act, createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { SpoilerGate } from "./spoiler-gate";

const copy = {
  description: messages.common.spoiler.wholeDescription,
  showNote: messages.common.spoiler.showNote,
  title: messages.common.spoiler.hidden,
};

describe("SpoilerGate", () => {
  it.each(["whole", "compact"] as const)(
    "shows the %s gate title, description and a named reveal button",
    (variant) => {
      renderWithProviders(
        <SpoilerGate
          description={copy.description}
          reveal={{ label: copy.showNote, onReveal: vi.fn() }}
          title={copy.title}
          variant={variant}
        />,
      );

      expect(screen.getByText(copy.title)).toBeInTheDocument();
      expect(screen.getByText(copy.description)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: copy.showNote })).toBeEnabled();
    },
  );

  it("leaves the description out of a compact gate that has none", () => {
    renderWithProviders(
      <SpoilerGate
        reveal={{ label: copy.showNote, onReveal: vi.fn() }}
        title={copy.title}
        variant="compact"
      />,
    );

    expect(screen.getByText(copy.title)).toBeInTheDocument();
    expect(screen.queryByText(copy.description)).not.toBeInTheDocument();
  });

  it("hands the clicked reveal button to onReveal so focus can return to it", async () => {
    const onReveal = vi.fn();
    renderWithProviders(
      <SpoilerGate reveal={{ label: copy.showNote, onReveal }} title={copy.title} />,
    );

    const button = screen.getByRole("button", { name: copy.showNote });
    await userEvent.click(button);

    expect(onReveal).toHaveBeenCalledTimes(1);
    expect(onReveal).toHaveBeenCalledWith(button);
  });

  it("marks the reveal button busy and blocks a second reveal while pending", async () => {
    const onReveal = vi.fn();
    renderWithProviders(
      <SpoilerGate
        reveal={{ isPending: true, label: copy.showNote, onReveal }}
        title={copy.title}
      />,
    );

    const button = screen.getByRole("button", { name: copy.showNote });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    await userEvent.click(button);

    expect(onReveal).not.toHaveBeenCalled();
  });

  it("exposes the reveal button through the ref so a closing view can focus it", () => {
    const ref = createRef<HTMLButtonElement>();
    renderWithProviders(
      <SpoilerGate reveal={{ label: copy.showNote, onReveal: vi.fn(), ref }} title={copy.title} />,
    );

    act(() => ref.current?.focus());

    expect(screen.getByRole("button", { name: copy.showNote })).toHaveFocus();
  });

  it("renders a caller action in place of the reveal button", () => {
    renderWithProviders(
      <SpoilerGate action={<a href="/books/b1">{copy.showNote}</a>} title={copy.title} />,
    );

    expect(screen.getByRole("link", { name: copy.showNote })).toHaveAttribute("href", "/books/b1");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
