import "@testing-library/jest-dom/vitest";
import type { GenreView } from "@app/shared";

import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { GenresField } from "./genres-field";

const copy = messages.books.classification;
const GENRES = ["Драма", "Комедія", "Містика", "Поезія", "Проза", "Фентезі"].map(
  (name, index): GenreView => ({
    groupKey: "fiction",
    groupName: "Художня література",
    id: `genre-${index}`,
    isDefault: true,
    key: `genre-${index}`,
    name,
  }),
);

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) =>
      Promise.resolve(
        new Response(JSON.stringify(String(input).includes("/recent") ? [] : GENRES), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      ),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GenresField", () => {
  it("keeps the typed term after a genre is picked", async () => {
    renderWithProviders(<Host initial={[]} />);
    await openPicker();
    const search = await screen.findByPlaceholderText(copy.genresSearch);
    await userEvent.type(search, "Драма");

    await userEvent.click(screen.getByRole("option", { name: "Драма" }));

    expect(search).toHaveValue("Драма");
    expect(screen.getByRole("button", { name: "Прибрати Драма" })).toBeInTheDocument();
  });

  it("shows but locks the remaining genres at the limit", async () => {
    renderWithProviders(<Host initial={GENRES.slice(0, 5).map(({ key }) => key)} />);
    await openPicker();

    expect(await screen.findByRole("option", { name: "Фентезі" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByText(/Досягнуто ліміту: 5/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("option", { name: "Драма" }));

    expect(screen.getByRole("option", { name: "Фентезі" })).not.toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });
});

function Host({ initial }: { initial: string[] }) {
  const [value, setValue] = useState(initial);
  return <GenresField onChange={setValue} value={value} />;
}

async function openPicker() {
  const trigger = await screen.findByRole("button", { name: copy.genresPlaceholder });
  await waitFor(() => expect(trigger).toBeEnabled());
  await userEvent.click(trigger);
}
