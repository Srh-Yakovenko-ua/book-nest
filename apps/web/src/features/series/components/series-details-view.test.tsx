import "@testing-library/jest-dom/vitest";

import type { SeriesDetailsView as SeriesDetailsViewModel } from "@app/shared";
import type { ReactNode } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/sonner";
import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { seriesCatalogArrival } from "../model/series-catalog-arrival";
import {
  makeSeriesBookView,
  makeSeriesDetailsView,
  makeSeriesStats,
} from "../model/series.fixtures";
import { SeriesDetailsView } from "./series-details-view";

const { replaceMock } = vi.hoisted(() => ({ replaceMock: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
}));

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/api/genres")) {
        return Promise.resolve(
          new Response("[]", { headers: { "Content-Type": "application/json" } }),
        );
      }
      if (init?.method === "DELETE") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              deletedAt: "2026-12-19T10:00:00.000Z",
              purgeAt: "2027-01-18T10:00:00.000Z",
              seriesId: "series-1",
            }),
            { headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response("{}", { headers: { "Content-Type": "application/json" } }),
      );
    }),
  );
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const seriesActions = {
  addBookDialog: messages.series.addBookDialog,
  deleteDialog: messages.series.deleteDialog,
  details: messages.series.details,
};

function makeFullyReadSeries(): SeriesDetailsViewModel {
  return makeSeriesDetailsView({
    books: [
      makeSeriesBookView({ id: "b1", partNumber: 1, readingStatus: "finished" }),
      makeSeriesBookView({
        id: "b2",
        partNumber: 2,
        readingStatus: "finished",
        title: "Ковадло зірок",
      }),
    ],
    booksInSeries: 2,
    finishedInSeries: 2,
    nextBook: null,
    readingInSeries: 0,
    stats: makeSeriesStats({ booksCount: 2, finishedCount: 2, readingCount: 0, unreadCount: 0 }),
    status: "completed",
    totalBooks: 2,
  });
}

async function openDeleteDialog() {
  await userEvent.click(screen.getByRole("button", { name: seriesActions.details.menu }));
  await userEvent.click(
    await screen.findByRole("menuitem", { name: seriesActions.details.delete }),
  );
  return screen.findByRole("alertdialog", { name: seriesActions.deleteDialog.title });
}

function renderView(details: SeriesDetailsViewModel) {
  return renderWithProviders(
    <NuqsTestingAdapter>
      <SeriesDetailsView details={details} />
    </NuqsTestingAdapter>,
  );
}

describe("SeriesDetailsView", () => {
  it("shows the completion state once the whole series is read", () => {
    renderView(makeFullyReadSeries());

    expect(screen.getAllByText("Прогрес читання").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Серію прочитано повністю").length).toBeGreaterThan(0);
  });

  it("keeps the progress card while the series is unfinished", () => {
    renderView(makeSeriesDetailsView());

    expect(screen.getAllByText("Прогрес читання").length).toBeGreaterThan(0);
  });

  it("keeps the progress card for an empty series so its empty state stays visible", () => {
    renderView(
      makeSeriesDetailsView({
        books: [],
        booksInSeries: 0,
        finishedInSeries: 0,
        nextBook: null,
        readingInSeries: 0,
        stats: makeSeriesStats({
          averageRating: null,
          booksCount: 0,
          finishedCount: 0,
          pagesCount: null,
          readingCount: 0,
          unreadCount: 0,
        }),
        totalBooks: null,
      }),
    );

    expect(screen.getAllByText("Прогрес читання").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Читання серії ще не розпочато").length).toBeGreaterThan(0);
  });

  it("adds a characters tab after notes and keeps the books tab open by default", () => {
    const labels = messages.series.details.tabs;

    renderView(makeSeriesDetailsView());

    const tabs = within(screen.getByRole("tablist")).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      labels.books,
      labels.about,
      labels.notes,
      labels.characters,
    ]);
    expect(screen.getByRole("tab", { name: labels.books })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: labels.characters })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });
});

describe("SeriesDetailsView actions", () => {
  it("offers edit and delete in the hero menu", async () => {
    renderView(makeSeriesDetailsView({ name: "Хроніки Дюни" }));

    await userEvent.click(screen.getByRole("button", { name: seriesActions.details.menu }));

    expect(
      await screen.findByRole("menuitem", { name: seriesActions.details.edit }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: seriesActions.details.delete }),
    ).toBeInTheDocument();
  });

  it("names the series and promises to keep its books in the delete confirmation", async () => {
    renderView(makeSeriesDetailsView({ booksInSeries: 3, name: "Хроніки Дюни" }));

    const dialog = await openDeleteDialog();

    expect(
      within(dialog).getByText(
        "Серію «Хроніки Дюни» буде переміщено до кошика, звідки її можна відновити.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("3 книги залишаться у бібліотеці.")).toBeInTheDocument();
  });

  it("replaces the route with the series catalog after the series is deleted", async () => {
    seriesCatalogArrival.consumeHeadingFocus();
    renderView(makeSeriesDetailsView({ name: "Хроніки Дюни" }));

    const dialog = await openDeleteDialog();
    await userEvent.click(
      within(dialog).getByRole("button", { name: seriesActions.deleteDialog.confirm }),
    );

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/series"));
    expect(seriesCatalogArrival.consumeHeadingFocus()).toBe(true);
  });

  it("stays on the page with focus back on the hero menu and no heading focus request when the reader signs out while the delete is pending", async () => {
    const answerFetch = fetch;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "DELETE") clearRecoveryFeedback();
      return answerFetch(input, init);
    });
    seriesCatalogArrival.consumeHeadingFocus();
    renderView(makeSeriesDetailsView({ name: "Хроніки Дюни" }));

    const dialog = await openDeleteDialog();
    await userEvent.click(
      within(dialog).getByRole("button", { name: seriesActions.deleteDialog.confirm }),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: seriesActions.details.menu })).toHaveFocus(),
    );
    expect(replaceMock).not.toHaveBeenCalled();
    expect(seriesCatalogArrival.consumeHeadingFocus()).toBe(false);
  });

  it("confirms the deletion in a toast whose Restore targets the exact deletion", async () => {
    registerAuthBridge({
      getAccessToken: () => null,
      getGeneration: () => 0,
      getUserId: () => "reader-a",
      refresh: () => Promise.resolve("token"),
    });
    renderWithProviders(<Toaster />);
    renderView(makeSeriesDetailsView({ name: "Хроніки Дюни" }));
    const dialog = await openDeleteDialog();
    await userEvent.click(
      within(dialog).getByRole("button", { name: seriesActions.deleteDialog.confirm }),
    );

    expect(await screen.findByText(messages.series.deleteFeedback.deleted)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Відновити серію «Хроніки Дюни»" }));

    await waitFor(() =>
      expect(
        vi
          .mocked(fetch)
          .mock.calls.map(([input]) => new URL(String(input), "http://localhost"))
          .find((url) => url.pathname === "/api/series/series-1/restore")
          ?.searchParams.get("expectedDeletedAt"),
      ).toBe("2026-12-19T10:00:00.000Z"),
    );
  });

  it("returns focus to the hero menu when the delete is cancelled", async () => {
    renderView(makeSeriesDetailsView({ name: "Хроніки Дюни" }));

    const dialog = await openDeleteDialog();
    await userEvent.click(
      within(dialog).getByRole("button", { name: messages.common.confirmation.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: seriesActions.details.menu })).toHaveFocus(),
    );
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("returns focus to the hero menu when adding a book is cancelled", async () => {
    const { addBookDialog } = seriesActions;
    const searchOption = new RegExp(`^${addBookDialog.optionSearchTitle}`);
    renderView(makeSeriesDetailsView({ name: "Хроніки Дюни" }));

    await userEvent.click(screen.getByRole("button", { name: seriesActions.details.menu }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: seriesActions.details.addBook }),
    );
    const dialog = await screen.findByRole("dialog", { name: addBookDialog.chooseTitle });
    await userEvent.click(within(dialog).getByRole("button", { name: searchOption }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: messages.common.form.cancel }),
    );

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: seriesActions.details.menu })).toHaveFocus(),
    );
  });

  it("focuses the add-book dialog itself when it opens from the hero menu", async () => {
    const { addBookDialog } = seriesActions;
    renderView(makeSeriesDetailsView({ name: "Хроніки Дюни" }));

    await userEvent.click(screen.getByRole("button", { name: seriesActions.details.menu }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: seriesActions.details.addBook }),
    );
    const dialog = await screen.findByRole("dialog", { name: addBookDialog.chooseTitle });

    await waitFor(() => expect(dialog).toHaveFocus());
  });
});
