import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { NoteSelectedCharacters } from "./note-selected-characters";

const copy = messages.notes.form.characters;

const CHIP_LAYOUT = { height: 30, perRow: 2, rowStep: 36 } as const;

const CHARACTERS = ["Чані", "Стілгар", "Джессіка", "Лето", "Ґурні", "Дункан"].map((name) => ({
  avatarUrl: null,
  id: name,
  name,
}));

function removeButton(name: string): HTMLElement {
  return screen.getByRole("button", { name: copy.remove.replace("{name}", name) });
}

function SelectionHarness() {
  const [selected, setSelected] = useState(CHARACTERS);
  return (
    <NoteSelectedCharacters
      fixedCharacterId={null}
      onRemove={(id) => setSelected((current) => current.filter((option) => option.id !== id))}
      selected={selected}
    />
  );
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(CHIP_LAYOUT.height);
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    const index = [...(this.parentElement?.children ?? [])].indexOf(this);
    return Math.floor(index / CHIP_LAYOUT.perRow) * CHIP_LAYOUT.rowStep;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("NoteSelectedCharacters", () => {
  it("collapses everything past two rows and expands it on request", async () => {
    renderWithProviders(<SelectionHarness />);

    const more = screen.getByRole("button", { name: copy.showMore.replace("{count}", "2") });
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Ґурні").closest("li")).toHaveClass("invisible");

    await userEvent.click(more);

    expect(screen.getByText("Ґурні").closest("li")).not.toHaveClass("invisible");
    expect(screen.getByRole("button", { name: copy.showLess })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("moves focus to the visible neighbour when the last visible chip is removed", async () => {
    renderWithProviders(<SelectionHarness />);

    await userEvent.click(removeButton("Лето"));

    expect(removeButton("Джессіка")).toHaveFocus();
  });
});
