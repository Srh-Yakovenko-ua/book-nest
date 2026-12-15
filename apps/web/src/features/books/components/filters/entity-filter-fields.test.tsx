import "@testing-library/jest-dom/vitest";

import type { GenreView } from "@app/shared";
import type { ReactNode } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import { GenreFilterField } from "./entity-filter-fields";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const FIELD_LABEL = "Жанри";

const COPY = {
  loading: messages.common.loading,
  unavailableGenre: messages.common.filters.unavailable.genre,
} as const;

const GENRE_CATALOG: GenreView[] = [
  {
    groupKey: "fiction",
    groupName: "Художня література",
    id: "genre-fantasy",
    isDefault: true,
    key: "fantasy",
    name: "Фентезі",
  },
  {
    groupKey: "fiction",
    groupName: "Художня література",
    id: "genre-science-fiction",
    isDefault: true,
    key: "science-fiction",
    name: "Наукова фантастика",
  },
];

const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>();

function catalogResponse(): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(GENRE_CATALOG), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    }),
  );
}

function showGenreField(
  selected: string[],
  respondWithCatalog: () => Promise<Response> = catalogResponse,
) {
  fetchMock.mockImplementation((input) =>
    String(input).includes("/api/genres")
      ? respondWithCatalog()
      : Promise.reject(new Error(`unexpected fetch: ${String(input)}`)),
  );
  renderWithProviders(
    <GenreFilterField
      label={FIELD_LABEL}
      onChange={vi.fn()}
      onRetry={vi.fn()}
      options={[{ count: 4, label: "Фентезі", value: "fantasy" }]}
      status="success"
      value={selected}
    />,
  );
  return screen.getByRole("list", { name: FIELD_LABEL });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("GenreFilterField selected genres missing from the facet options", () => {
  it("names the chip by the genre catalog", async () => {
    const chips = showGenreField(["science-fiction"]);

    expect(await within(chips).findByText("Наукова фантастика")).toBeInTheDocument();
  });

  it("lists the genre by its catalog name without a count", async () => {
    const chips = showGenreField(["science-fiction"]);
    await within(chips).findByText("Наукова фантастика");

    await userEvent.click(
      screen.getByRole("button", { name: `${FIELD_LABEL} Наукова фантастика` }),
    );
    const listbox = await screen.findByRole("listbox", { name: FIELD_LABEL });

    expect(
      within(listbox)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Наукова фантастика", "Фентезі4"]);
  });

  it("shows the loading label while the genre catalog is loading", () => {
    const chips = showGenreField(["science-fiction"], () => new Promise<Response>(() => {}));

    expect(within(chips).getByText(COPY.loading)).toBeInTheDocument();
  });

  it("marks a genre the catalog does not know as unavailable", async () => {
    const chips = showGenreField(["retired-genre"]);

    expect(await within(chips).findByText(COPY.unavailableGenre)).toBeInTheDocument();
  });
});
