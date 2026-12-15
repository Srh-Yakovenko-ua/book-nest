import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";

import { renderWithProviders, screen, within } from "@/test-utils";

import { FilterSection } from "./filter-section";

describe("FilterSection", () => {
  it("groups its fields under a group named by the title", () => {
    renderWithProviders(
      <FilterSection title="Жанри">
        <input aria-label="Фентезі" type="checkbox" />
      </FilterSection>,
    );

    const group = screen.getByRole("group", { name: "Жанри" });

    expect(within(group).getByRole("checkbox", { name: "Фентезі" })).toBeInTheDocument();
  });

  it("links the description to the group", () => {
    renderWithProviders(
      <FilterSection description="Можна обрати кілька жанрів" title="Жанри">
        <input aria-label="Фентезі" type="checkbox" />
      </FilterSection>,
    );

    expect(screen.getByRole("group", { name: "Жанри" })).toHaveAccessibleDescription(
      "Можна обрати кілька жанрів",
    );
  });

  it("leaves the group undescribed without a description", () => {
    renderWithProviders(
      <FilterSection title="Жанри">
        <input aria-label="Фентезі" type="checkbox" />
      </FilterSection>,
    );

    expect(screen.getByRole("group", { name: "Жанри" })).not.toHaveAttribute("aria-describedby");
  });

  it("lets a field inside take its name from the title through the given title id", () => {
    renderWithProviders(
      <FilterSection title="Спойлери" titleId="spoilers-title">
        <button aria-labelledby="spoilers-title" type="button">
          Приховувати
        </button>
      </FilterSection>,
    );

    expect(screen.getByRole("group", { name: "Спойлери" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Спойлери" })).toBeInTheDocument();
  });

  it("lets a field inside take its description through the given description id", () => {
    renderWithProviders(
      <FilterSection
        description="Можна обрати кілька типів"
        descriptionId="types-hint"
        title="Типи зв'язків"
      >
        <input aria-describedby="types-hint" aria-label="Родина" type="checkbox" />
      </FilterSection>,
    );

    expect(screen.getByRole("group", { name: "Типи зв'язків" })).toHaveAccessibleDescription(
      "Можна обрати кілька типів",
    );
    expect(screen.getByRole("checkbox", { name: "Родина" })).toHaveAccessibleDescription(
      "Можна обрати кілька типів",
    );
  });
});
