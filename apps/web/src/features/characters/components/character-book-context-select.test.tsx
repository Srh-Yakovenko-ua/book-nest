import "@testing-library/jest-dom/vitest";

import type { Nullable } from "@app/shared";
import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { CharacterBookContextSelect } from "./character-book-context-select";

type SelectProps = ComponentProps<typeof CharacterBookContextSelect>;

const copy = messages.characters.page.hub.bookContext;

const BOOKS = {
  sword: { id: "7a1c2e3f-4b5d-4e6f-8a9b-0c1d2e3f4a5b", title: "Меч призначення" },
  wish: { id: "5d3b8a51-6f0e-4c2a-9b7d-1e2f3a4b5c6d", title: "Останнє бажання" },
} as const;

const SUBSET_LABEL = "Обрано книг: 2";

async function openedOptions(): Promise<Nullable<string>[]> {
  await userEvent.click(screen.getByRole("combobox", { name: copy.label }));
  return (await screen.findAllByRole("option")).map((option) => option.textContent);
}

async function pickOption(title: string) {
  await userEvent.click(screen.getByRole("combobox", { name: copy.label }));
  await userEvent.click(await screen.findByRole("option", { name: title }));
}

function renderSelect(props: Partial<SelectProps> = {}) {
  const onChange = vi.fn<SelectProps["onChange"]>();
  const view = renderWithProviders(
    <CharacterBookContextSelect
      allowsGlobal
      books={[BOOKS.wish, BOOKS.sword]}
      onChange={onChange}
      selectedBookId={null}
      {...props}
    />,
  );
  return { container: view.container, onChange };
}

describe("CharacterBookContextSelect with one book", () => {
  it("names the book without a choice when all books are not offered", () => {
    renderSelect({ allowsGlobal: false, books: [BOOKS.wish], selectedBookId: BOOKS.wish.id });

    expect(screen.getByText("Останнє бажання")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("offers all books and the book when all books are allowed", async () => {
    renderSelect({ books: [BOOKS.wish] });

    expect(await openedOptions()).toEqual([copy.all, "Останнє бажання"]);
  });
});

describe("CharacterBookContextSelect without books", () => {
  it.each([true, false])("renders nothing when allowsGlobal is %s", (allowsGlobal) => {
    const { container } = renderSelect({ allowsGlobal, books: [] });

    expect(container).toBeEmptyDOMElement();
  });
});

describe("CharacterBookContextSelect choice", () => {
  it("is named by its visible label", () => {
    renderSelect();

    expect(screen.getByRole("combobox")).toHaveAccessibleName("Книга");
  });

  it.each<{ selectedBookId: Nullable<string>; shown: string }>([
    { selectedBookId: null, shown: copy.all },
    { selectedBookId: BOOKS.sword.id, shown: "Меч призначення" },
  ])("shows «$shown» as the current choice", ({ selectedBookId, shown }) => {
    renderSelect({ selectedBookId });

    expect(screen.getByRole("combobox", { name: copy.label })).toHaveTextContent(shown);
  });

  it.each<{ expected: Nullable<string>; option: string; selectedBookId: Nullable<string> }>([
    { expected: BOOKS.sword.id, option: "Меч призначення", selectedBookId: null },
    { expected: null, option: copy.all, selectedBookId: BOOKS.sword.id },
  ])("hands over $expected when «$option» is chosen", async (choice) => {
    const { onChange } = renderSelect({ selectedBookId: choice.selectedBookId });

    await pickOption(choice.option);

    expect(onChange).toHaveBeenCalledExactlyOnceWith(choice.expected);
  });
});

describe("CharacterBookContextSelect with a subset of books", () => {
  it("shows the subset label without offering it as an option", async () => {
    renderSelect({ subsetLabel: SUBSET_LABEL });

    expect(screen.getByRole("combobox", { name: copy.label })).toHaveTextContent(SUBSET_LABEL);
    expect(await openedOptions()).toEqual([copy.all, "Останнє бажання", "Меч призначення"]);
  });

  it.each<{ expected: Nullable<string>; option: string }>([
    { expected: null, option: copy.all },
    { expected: BOOKS.wish.id, option: "Останнє бажання" },
  ])("is replaced by «$option»", async ({ expected, option }) => {
    const { onChange } = renderSelect({ subsetLabel: SUBSET_LABEL });

    await pickOption(option);

    expect(onChange).toHaveBeenCalledExactlyOnceWith(expected);
  });
});
