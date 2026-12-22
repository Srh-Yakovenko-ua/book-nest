import "@testing-library/jest-dom/vitest";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { fireEvent, renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { CreateBookFormValues } from "../model/create-book-form";

import { TagsField } from "./tags-field";

const classification = messages.books.classification;

const SAVED_TAGS = [
  { color: "sage", id: "tag-slow-burn", name: "slow burn" },
  { color: "rose", id: "tag-cozy", name: "cozy" },
];

let hasTagsFailed: boolean;

beforeEach(() => {
  hasTagsFailed = false;
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname !== "/api/tags") {
        return Promise.resolve(new Response(null, { status: 404 }));
      }
      if (hasTagsFailed) return Promise.resolve(new Response("{}", { status: 400 }));
      const term = url.searchParams.get("search") ?? "";
      const items = SAVED_TAGS.filter(({ name }) => name.includes(term.toLowerCase()));
      return Promise.resolve(
        new Response(
          JSON.stringify({
            items,
            page: 1,
            pagesCount: 1,
            pageSize: 20,
            totalCount: items.length,
          }),
          { headers: { "Content-Type": "application/json" }, status: 200 },
        ),
      );
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TagsField picker", () => {
  it("offers saved tags without any control that deletes a tag globally", async () => {
    renderWithProviders(<TagsFieldHost />);

    await userEvent.click(screen.getByRole("combobox"));

    const listbox = await screen.findByRole("listbox");
    expect(await within(listbox).findByRole("option", { name: "slow burn" })).toBeInTheDocument();
    expect(within(listbox).getByRole("option", { name: "cozy" })).toBeInTheDocument();
    expect(within(listbox).queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /Видалити/ })).not.toBeInTheDocument();
  });

  it("adds a saved tag to the book when it is picked", async () => {
    renderWithProviders(<TagsFieldHost />);

    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: "slow burn" }));

    expect(screen.getByRole("button", { name: "Видалити тег «slow burn»" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "slow burn" })).not.toBeInTheDocument();
  });

  it("paints a picked tag in its own color with a hash before the name", async () => {
    renderWithProviders(<TagsFieldHost />);

    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: "slow burn" }));

    const chip = screen.getByRole("button", { name: "Видалити тег «slow burn»" }).parentElement;
    if (chip === null) throw new Error("no chip");
    expect(chip.style.backgroundColor).toBe("var(--tag-sage)");
    expect(chip.style.color).toBe("var(--tag-sage-foreground)");
    expect(chip.querySelector("use")).toHaveAttribute("href", "/icons/ui-icons.svg#i-hash");
  });
});

describe("TagsField limit", () => {
  it("keeps the tags when the empty space of the field is clicked", async () => {
    renderWithProviders(<TagsFieldHost />);
    const input = screen.getByRole("combobox");
    await userEvent.click(input);
    await userEvent.click(await screen.findByRole("option", { name: "slow burn" }));
    const field = input.closest<HTMLElement>("[data-slot=tag-input]");
    if (field === null) throw new Error("no field");

    await userEvent.click(field);

    expect(screen.getByRole("button", { name: "Видалити тег «slow burn»" })).toBeInTheDocument();
  });

  it("removes a tag with Enter on its remove button instead of adding another", async () => {
    renderWithProviders(<TagsFieldHost />);
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(await screen.findByRole("option", { name: "slow burn" }));

    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Видалити тег «slow burn»" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    expect(screen.queryByRole("button", { name: /^Видалити тег/ })).not.toBeInTheDocument();
  });

  it("picks a saved tag with the arrow keys and Enter", async () => {
    renderWithProviders(<TagsFieldHost />);
    const input = screen.getByRole("combobox");
    await userEvent.click(input);
    const option = await screen.findByRole("option", { name: "cozy" });

    await waitFor(() => expect(option).not.toHaveAttribute("aria-disabled", "true"));

    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(input).toHaveAttribute("aria-activedescendant", option.id));
    await userEvent.keyboard("{Enter}");

    expect(screen.getByRole("button", { name: "Видалити тег «cozy»" })).toBeInTheDocument();
  });

  it("blocks the sixteenth tag", () => {
    renderWithProviders(<TagsFieldHost tags={tagNames(15)} />);

    expect(screen.getByRole("combobox")).toHaveAttribute("readonly");
    expect(screen.getByText("15/15")).toBeInTheDocument();
  });

  it("shows a legacy set in full and only lets it shrink", async () => {
    renderWithProviders(<TagsFieldHost tags={tagNames(20)} />);

    expect(screen.getAllByRole("button", { name: /^Видалити тег/ })).toHaveLength(20);
    expect(screen.getByText("20/15")).toBeInTheDocument();
    expect(screen.getByText(classification.tagsOverLimit)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Видалити тег «legacy 1»" }));

    expect(screen.getByText("19/15")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveAttribute("readonly");
  });
});

describe("TagsField typed text", () => {
  it("stops saving while a typed tag is neither added nor cleared", async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<TagsFieldHost onSubmit={onSubmit} />);
    const input = screen.getByRole("combobox");
    await userEvent.type(input, "winter");

    submitForm(input);

    expect(await screen.findByRole("alert")).toHaveTextContent(classification.tagsUncommitted);
    expect(input).toHaveFocus();
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.clear(input);
    submitForm(input);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it("offers a new tag only once the exact lookup has settled", async () => {
    renderWithProviders(<TagsFieldHost />);

    await userEvent.type(screen.getByRole("combobox"), "winter");
    expect(screen.queryByRole("option", { name: /Додати новий тег/ })).not.toBeInTheDocument();

    await userEvent.click(await screen.findByRole("option", { name: /Додати новий тег «winter»/ }));

    expect(screen.getByRole("button", { name: "Видалити тег «winter»" })).toBeInTheDocument();
  });

  it("offers a retry and no new tag when the lookup failed", async () => {
    hasTagsFailed = true;
    renderWithProviders(<TagsFieldHost />);

    await userEvent.type(screen.getByRole("combobox"), "winter");

    expect(await screen.findByText(messages.books.lookup.error)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: messages.common.retry })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Додати новий тег/ })).not.toBeInTheDocument();
  });
});

function submitForm(input: HTMLElement) {
  const form = input.closest("form");
  if (form === null) throw new Error("no form");
  fireEvent.submit(form);
}

function tagNames(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `legacy ${index + 1}`);
}

function TagsFieldHost({
  onSubmit = () => undefined,
  tags = [],
}: {
  onSubmit?: () => void;
  tags?: string[];
}) {
  const { control, formState, handleSubmit } = useForm<CreateBookFormValues>({
    defaultValues: { tags },
  });
  return (
    <form onSubmit={(event) => void handleSubmit(onSubmit)(event)}>
      <TagsField
        control={control}
        errors={formState.errors}
        tagColorOf={(name) => (name === "slow burn" ? "sage" : "parchment")}
      />
    </form>
  );
}
