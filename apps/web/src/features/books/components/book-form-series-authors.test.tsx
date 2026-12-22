import "@testing-library/jest-dom/vitest";

import type { BookView, SeriesView, UserView } from "@app/shared";

import { BOOK_SERIES_ERROR_CODES } from "@app/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/features/auth";
import { makeSeriesDetailsView, makeSeriesView } from "@/features/series/model/series.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeBookView, makeEditGuard } from "./book-details.fixtures";
import { BookForm } from "./book-form";

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

const copy = messages.books;
const conflictCopy = copy.series.authorsConflict;

const SAPKOWSKI = { id: "11111111-1111-4111-8111-111111111111", name: "Анджей Сапковський" };
const YARROS = { id: "22222222-2222-4222-8222-222222222222", name: "Ребекка Яррос" };

const READER: UserView = {
  createdAt: "2026-01-01T00:00:00.000Z",
  dateOfBirth: null,
  email: "reader@book-nest.net",
  emailVerified: true,
  id: "user-reader",
  name: "Reader",
  nickname: "reader",
  role: "user",
};

const WITCHER = makeSeriesView({
  authors: [SAPKOWSKI],
  dominantPublisher: null,
  genres: [],
  id: "33333333-3333-4333-8333-333333333333",
  name: "Відьмак",
  totalBooks: null,
});

const EMPYREAN = makeSeriesView({
  authors: [YARROS],
  dominantPublisher: null,
  genres: ["romance"],
  id: "44444444-4444-4444-8444-444444444444",
  name: "Емпіреї",
  totalBooks: null,
});

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function authorsInput(): HTMLElement {
  return screen.getByRole("combobox", { name: copy.fields.author });
}

function bookWrites() {
  return fetchMock.mock.calls.filter(([, init]) => (init?.method ?? "GET") !== "GET");
}

async function choosePartOfSeries() {
  await userEvent.click(screen.getByRole("radio", { name: copy.bookType.options.series_part }));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function mockApi(series: SeriesView[]) {
  fetchMock.mockImplementation((input, init) => {
    const path = String(input);
    if ((init?.method ?? "GET") !== "GET") {
      return Promise.resolve(
        jsonResponse(
          {
            errorsMessages: [
              {
                code: BOOK_SERIES_ERROR_CODES.authorsConflict,
                field: "authors",
                message: "Book authors must match the authors of the series",
              },
            ],
          },
          400,
        ),
      );
    }
    if (path.includes(`/api/series/${WITCHER.id}`)) {
      return Promise.resolve(
        jsonResponse(makeSeriesDetailsView({ ...WITCHER, authors: [YARROS] })),
      );
    }
    if (path.includes("/api/genres") || path.includes("/recent")) {
      return Promise.resolve(jsonResponse([]));
    }
    return Promise.resolve(page(path.includes("/api/series") ? series : []));
  });
}

function page(items: unknown[]): Response {
  return jsonResponse({
    items,
    page: 1,
    pagesCount: 1,
    pageSize: 20,
    totalCount: items.length,
  });
}

async function pickSeries(name: string) {
  await userEvent.click(seriesInput());
  await userEvent.click(await screen.findByRole("option", { name: new RegExp(name) }));
}

function removeAuthorButton(name: string) {
  return screen.queryByRole("button", {
    name: copy.fields.authorsRemove.replace("{name}", name),
  });
}

function renderEdit(overrides: Partial<BookView> = {}) {
  const book = {
    ...makeBookView({ authors: [SAPKOWSKI], ...overrides }),
    editGuard: makeEditGuard(),
  };
  renderWithProviders(<BookForm book={book} mode="edit" />);
}

function seriesInput(): HTMLElement {
  return screen.getByLabelText(copy.bookType.series);
}

vi.stubGlobal("fetch", fetchMock);

beforeEach(() => {
  sessionStorage.clear();
  useAuthStore.getState().setSession("access-token", READER);
  fetchMock.mockReset();
  mockApi([WITCHER, EMPYREAN]);
});

afterEach(() => {
  act(() => {
    useAuthStore.getState().clearSession();
  });
  sessionStorage.clear();
  vi.clearAllMocks();
});

describe("BookForm series authors", () => {
  it("picks a new author with Enter without saving the book", async () => {
    renderWithProviders(<BookForm mode="create" />);

    await userEvent.type(authorsInput(), "Клава Тест");
    await waitFor(() =>
      expect(screen.getByRole("option", { name: /Клава Тест/ })).not.toHaveAttribute(
        "aria-disabled",
        "true",
      ),
    );
    await userEvent.keyboard("{Enter}");

    expect(removeAuthorButton("Клава Тест")).toBeInTheDocument();
    expect(bookWrites()).toHaveLength(0);
  });

  it("fills empty authors from the chosen series and makes them read-only", async () => {
    renderWithProviders(<BookForm mode="create" />);
    await choosePartOfSeries();

    await pickSeries(WITCHER.name);

    expect(await screen.findByText(copy.fields.authorsFromSeries)).toBeInTheDocument();
    expect(authorsInput()).toHaveAttribute("readonly");
    expect(authorsInput()).toHaveAccessibleDescription(copy.fields.authorsFromSeries);
    expect(removeAuthorButton(SAPKOWSKI.name)).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("links a series with the same authors without asking", async () => {
    renderEdit();
    await choosePartOfSeries();

    await pickSeries(WITCHER.name);

    await waitFor(() => expect(seriesInput()).toHaveValue(WITCHER.name));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByText(copy.fields.authorsFromSeries)).toBeInTheDocument();
  });

  it("asks about different authors and applies the series with its authors together", async () => {
    renderEdit();
    await choosePartOfSeries();

    await pickSeries(EMPYREAN.name);
    const dialog = await screen.findByRole("alertdialog", { name: conflictCopy.title });

    expect(
      within(within(dialog).getByRole("list", { name: conflictCopy.bookAuthors })).getByText(
        SAPKOWSKI.name,
      ),
    ).toBeInTheDocument();
    expect(
      within(within(dialog).getByRole("list", { name: conflictCopy.seriesAuthors })).getByText(
        YARROS.name,
      ),
    ).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: conflictCopy.useSeries }));

    await waitFor(() => expect(seriesInput()).toHaveValue(EMPYREAN.name));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByText(copy.fields.authorsFromSeries)).toBeInTheDocument();
    expect(screen.getAllByText(YARROS.name)).not.toHaveLength(0);
    expect(screen.queryByText(SAPKOWSKI.name)).not.toBeInTheDocument();
  });

  it("keeps the previous series, authors and genres when the series authors are declined", async () => {
    renderEdit({ bookType: "series_part", genres: [], partNumber: 3, series: WITCHER });

    await pickSeries(EMPYREAN.name);
    const dialog = await screen.findByRole("alertdialog", { name: conflictCopy.title });
    await userEvent.click(within(dialog).getByRole("button", { name: conflictCopy.keepMine }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(seriesInput()).toHaveValue(WITCHER.name);
    expect(screen.getByRole("spinbutton", { name: copy.bookType.partNumber })).toHaveValue("3");
    expect(screen.getAllByText(SAPKOWSKI.name)).not.toHaveLength(0);
    expect(screen.queryByText(new RegExp(EMPYREAN.name))).not.toBeInTheDocument();
  });

  it("keeps the linked series while another one is only being searched for", async () => {
    renderEdit({ bookType: "series_part", partNumber: 3, series: WITCHER });

    await userEvent.type(seriesInput(), " ем");
    expect(screen.getByText(copy.fields.authorsFromSeries)).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    expect(seriesInput()).toHaveValue(WITCHER.name);
  });

  it("leaves the authors in place and editable once the series is cleared", async () => {
    renderEdit({ bookType: "series_part", partNumber: 3, series: WITCHER });
    const field = seriesInput().parentElement;
    if (field === null) throw new Error("series field wrapper is missing");

    await userEvent.click(within(field).getByRole("button", { name: copy.fields.clear }));

    expect(seriesInput()).toHaveValue("");
    expect(removeAuthorButton(SAPKOWSKI.name)).toBeInTheDocument();
    expect(authorsInput()).not.toHaveAttribute("readonly");
  });

  it("does not lock the authors for a series without authors", async () => {
    mockApi([{ ...WITCHER, authors: [] }]);
    renderEdit();
    await choosePartOfSeries();

    await pickSeries(WITCHER.name);

    await waitFor(() => expect(seriesInput()).toHaveValue(WITCHER.name));
    expect(removeAuthorButton(SAPKOWSKI.name)).toBeInTheDocument();
  });

  it("offers a series without authors while the book already has one", async () => {
    const authorless = {
      ...WITCHER,
      authors: [],
      id: "55555555-5555-4555-8555-555555555555",
      name: "Сага",
    };
    const respondFromApi = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input, init) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/series" && url.searchParams.has("authorIds")) {
        const isIncluded = url.searchParams.get("includeAuthorless") === "true";
        return Promise.resolve(page(isIncluded ? [WITCHER, authorless] : [WITCHER]));
      }
      return respondFromApi?.(input, init) ?? Promise.reject(new Error("no api"));
    });
    renderEdit();
    await choosePartOfSeries();

    await pickSeries(authorless.name);

    await waitFor(() => expect(seriesInput()).toHaveValue(authorless.name));
    expect(removeAuthorButton(SAPKOWSKI.name)).toBeInTheDocument();
  });

  it("offers the current series authors after the server rejects the saved pair", async () => {
    renderEdit({ bookType: "series_part", partNumber: 3, publisher: null, series: WITCHER });
    const title = screen.getByLabelText(copy.fields.title);
    await userEvent.clear(title);
    await userEvent.type(title, "Кров ельфів");

    await userEvent.click(screen.getByRole("button", { name: copy.actions.save }));
    const dialog = await screen.findByRole("alertdialog", { name: conflictCopy.title });

    expect(bookWrites()).toHaveLength(1);
    expect(within(dialog).getByText(YARROS.name)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: conflictCopy.keepMine }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    expect(screen.getByText(conflictCopy.field)).toBeInTheDocument();
    expect(title).toHaveValue("Кров ельфів");
    expect(removeAuthorButton(SAPKOWSKI.name)).toBeInTheDocument();
    expect(seriesInput()).toHaveValue(WITCHER.name);
  });

  it("says at the series field that the chosen series is gone until another one is chosen", async () => {
    renderEdit({ bookType: "series_part", partNumber: 3, publisher: null, series: WITCHER });
    const respondFromApi = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input, init) => {
      const isWrite = (init?.method ?? "GET") !== "GET";
      if (isWrite || String(input).includes(`/api/series/${WITCHER.id}`)) {
        return Promise.resolve(jsonResponse({ message: "Series not found" }, 404));
      }
      return respondFromApi?.(input, init) ?? Promise.reject(new Error("no api"));
    });
    const title = screen.getByLabelText(copy.fields.title);
    await userEvent.clear(title);
    await userEvent.type(title, "Кров ельфів");

    await userEvent.click(screen.getByRole("button", { name: copy.actions.save }));

    expect(await screen.findByText(copy.bookType.errors.seriesGone)).toBeInTheDocument();
    expect(seriesInput()).toHaveAccessibleDescription(copy.bookType.errors.seriesGone);
    expect(seriesInput()).toHaveValue(WITCHER.name);
    expect(title).toHaveValue("Кров ельфів");

    await pickSeries(EMPYREAN.name);
    await userEvent.click(await screen.findByRole("button", { name: conflictCopy.useSeries }));

    await waitFor(() =>
      expect(screen.queryByText(copy.bookType.errors.seriesGone)).not.toBeInTheDocument(),
    );
  });
});
