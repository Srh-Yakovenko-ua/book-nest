import type { ReactNode } from "react";

import { BOOK_SERIES_ERROR_CODES } from "@app/shared";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const routerPush = vi.hoisted(() => vi.fn());

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    children,
    href,
    onNavigate,
  }: {
    children: ReactNode;
    href: string;
    onNavigate?: (event: { preventDefault: () => void }) => void;
  }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onNavigate?.({ preventDefault: () => undefined });
      }}
    >
      {children}
    </a>
  ),
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
}));

import {
  makeBookDetailsView,
  makeBookView,
  makeEditGuard,
} from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeSeriesView } from "../model/series.fixtures";
import { AddBookToSeriesDialog } from "./add-book-to-series-dialog";

const addBookDialog = messages.series.addBookDialog;
const picker = messages.books.singlePicker;

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SERIES_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const SOLO_BOOKS_PAGE = {
  items: [makeBookView({ id: BOOK_ID, series: null, title: "The Shadow of the Wind" })],
  page: 1,
  pagesCount: 1,
  pageSize: 20,
  totalCount: 1,
};

const EXCEEDS_TOTAL_BODY = {
  errorsMessages: [
    {
      code: "BOOK_PART_NUMBER_EXCEEDS_TOTAL",
      field: "partNumber",
      message: "Some other wording",
    },
  ],
};

const AUTHORS_CONFLICT_BODY = {
  errorsMessages: [
    {
      code: BOOK_SERIES_ERROR_CODES.authorsConflict,
      field: "authors",
      message: "Some other wording",
    },
  ],
};

const UNKNOWN_FIELD_ERROR_BODY = {
  errorsMessages: [{ code: "too_big", field: "partNumber", message: "Too big" }],
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("AddBookToSeriesDialog", () => {
  it("shows the exceeds-total error under the part number when the server reports that code", async () => {
    answerLinkWith(() => Promise.resolve(jsonResponse(EXCEEDS_TOTAL_BODY, 400)));
    renderWithProviders(
      <AddBookToSeriesDialog
        defaultPartNumber={3}
        onOpenChange={vi.fn()}
        open
        seriesId={SERIES_ID}
      />,
    );

    await chooseBookAndSubmit();

    expect(await screen.findByText(addBookDialog.partNumberExceedsTotal)).toBeInTheDocument();
    const partNumber = screen.getByRole("spinbutton", { name: addBookDialog.partNumber });
    expect(partNumber).toHaveAccessibleDescription(addBookDialog.partNumberExceedsTotal);
  });

  it("explains an authors conflict and keeps the chosen book and part", async () => {
    answerLinkWith(() => Promise.resolve(jsonResponse(AUTHORS_CONFLICT_BODY, 400)));
    renderWithProviders(
      <AddBookToSeriesDialog
        defaultPartNumber={3}
        onOpenChange={vi.fn()}
        open
        seriesId={SERIES_ID}
      />,
    );

    await chooseBookAndSubmit();

    expect(await screen.findByText(addBookDialog.authorsConflict)).toBeInTheDocument();
    expect(screen.queryByText(addBookDialog.genericError)).not.toBeInTheDocument();
    expect(screen.getByText("The Shadow of the Wind")).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: addBookDialog.partNumber })).toHaveValue("4");
    expect(screen.getByRole("button", { name: picker.change })).toBeEnabled();
  });

  it("asks the library only for books outside any series", async () => {
    answerLinkWith(() => new Promise<Response>(() => undefined));
    renderWithProviders(
      <AddBookToSeriesDialog
        defaultPartNumber={3}
        onOpenChange={vi.fn()}
        open
        seriesId={SERIES_ID}
      />,
    );

    await userEvent.click(searchOptionButton());
    await screen.findByRole("radiogroup", { name: picker.results });

    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(urls.some((url) => url.includes("bookType=solo"))).toBe(true);
  });

  it("shows the generic error instead of the raw server wording for an unknown field error", async () => {
    answerLinkWith(() => Promise.resolve(jsonResponse(UNKNOWN_FIELD_ERROR_BODY, 400)));
    renderWithProviders(
      <AddBookToSeriesDialog
        defaultPartNumber={3}
        onOpenChange={vi.fn()}
        open
        seriesId={SERIES_ID}
      />,
    );

    await chooseBookAndSubmit();

    expect(await screen.findByText(addBookDialog.genericError)).toBeInTheDocument();
    expect(screen.queryByText("Too big")).not.toBeInTheDocument();
  });

  it("sends only the series placement with the guard of the fresh details", async () => {
    answerLinkWith(() => Promise.resolve(jsonResponse(makeBookView({ id: BOOK_ID }), 200)));
    renderWithProviders(
      <AddBookToSeriesDialog
        defaultPartNumber={3}
        onOpenChange={vi.fn()}
        open
        seriesId={SERIES_ID}
      />,
    );

    await chooseBookAndSubmit();

    await waitFor(() =>
      expect(linkBodies()).toEqual([
        {
          bookType: "series_part",
          expectedEdit: { seriesPlacement: "seriesPlacement-v1" },
          partNumber: 4,
          seriesId: SERIES_ID,
        },
      ]),
    );
  });

  it("says the data changed when the book was edited elsewhere, without a resend", async () => {
    answerLinkWith(() =>
      Promise.resolve(
        jsonResponse(
          {
            code: "book_edit_conflict",
            details: { conflictKeys: ["seriesPlacement"] },
            message: "The book was changed",
          },
          409,
        ),
      ),
    );
    renderWithProviders(
      <AddBookToSeriesDialog
        defaultPartNumber={3}
        onOpenChange={vi.fn()}
        open
        seriesId={SERIES_ID}
      />,
    );

    await chooseBookAndSubmit();

    expect(await screen.findByText(messages.books.editConflict.title)).toBeInTheDocument();
    expect(linkBodies()).toHaveLength(1);
  });

  it("closes as added when the answer was lost but the book is in the series", async () => {
    let isLinked = false;
    fetchMock.mockImplementation((input, init) => {
      const url = String(input);
      if (init?.method === "PATCH") {
        isLinked = true;
        return Promise.reject(new TypeError("Failed to fetch"));
      }
      if (url.includes(`/api/books/${BOOK_ID}`)) {
        const series = isLinked ? makeSeriesView({ id: SERIES_ID }) : null;
        return Promise.resolve(
          jsonResponse(
            makeBookDetailsView({ editGuard: makeEditGuard(), id: BOOK_ID, series }),
            200,
          ),
        );
      }
      return Promise.resolve(jsonResponse(SOLO_BOOKS_PAGE, 200));
    });
    const onOpenChange = vi.fn();
    renderWithProviders(
      <AddBookToSeriesDialog
        defaultPartNumber={3}
        onOpenChange={onOpenChange}
        open
        seriesId={SERIES_ID}
      />,
    );

    await chooseBookAndSubmit();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(linkBodies()).toHaveLength(1);
  });

  it("stays open on Escape while the book is being added", async () => {
    const onOpenChange = vi.fn();
    answerLinkWith(() => new Promise<Response>(() => undefined));
    renderWithProviders(
      <AddBookToSeriesDialog
        defaultPartNumber={3}
        onOpenChange={onOpenChange}
        open
        seriesId={SERIES_ID}
      />,
    );

    await chooseBookAndSubmit();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: addBookDialog.submit })).toBeDisabled(),
    );
    await userEvent.keyboard("{Escape}");

    expect(screen.getByRole("button", { name: picker.change })).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("closes on Escape when nothing is being added", async () => {
    const onOpenChange = vi.fn();
    answerLinkWith(() => new Promise<Response>(() => undefined));
    renderWithProviders(
      <AddBookToSeriesDialog
        defaultPartNumber={3}
        onOpenChange={onOpenChange}
        open
        seriesId={SERIES_ID}
      />,
    );

    await userEvent.click(searchOptionButton());
    await screen.findByRole("radiogroup", { name: picker.results });
    await userEvent.click(screen.getByRole("textbox", { name: picker.search }));
    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("focuses the dialog itself on open instead of the first option", async () => {
    answerLinkWith(() => new Promise<Response>(() => undefined));
    renderWithProviders(
      <AddBookToSeriesDialog
        defaultPartNumber={3}
        onOpenChange={vi.fn()}
        open
        seriesId={SERIES_ID}
      />,
    );

    const dialog = await screen.findByRole("dialog", { name: addBookDialog.chooseTitle });

    await waitFor(() => expect(dialog).toHaveFocus());
  });
});

describe("AddBookToSeriesDialog leaving for a new book", () => {
  it("asks before a changed part number is dropped, then leaves once", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse({ ...SOLO_BOOKS_PAGE, items: [], totalCount: 0 }, 200)),
    );
    renderWithProviders(<ClosingDialog />);
    await userEvent.click(searchOptionButton());
    await userEvent.type(
      screen.getByRole("spinbutton", { name: addBookDialog.partNumber }),
      "{ArrowUp}",
    );

    await userEvent.click(await screen.findByRole("link", { name: addBookDialog.createNew }));
    expect(routerPush).not.toHaveBeenCalled();
    await userEvent.click(
      await screen.findByRole("button", { name: messages.common.discardChanges.confirm }),
    );

    await waitFor(() => expect(routerPush).toHaveBeenCalledOnce());
    expect(routerPush).toHaveBeenCalledWith(
      expect.stringContaining(`/books/new?seriesId=${SERIES_ID}`),
    );
  });
});

function answerLinkWith(respondToLink: () => Promise<Response>) {
  fetchMock.mockImplementation((input, init) => {
    const url = String(input);
    if (init?.method === "PATCH" && url.includes(`/api/books/${BOOK_ID}`)) return respondToLink();
    if (url.includes(`/api/books/${BOOK_ID}`)) {
      return Promise.resolve(
        jsonResponse(makeBookDetailsView({ editGuard: makeEditGuard(), id: BOOK_ID }), 200),
      );
    }
    if ((init?.method ?? "GET") === "GET" && url.includes("/api/books")) {
      return Promise.resolve(jsonResponse(SOLO_BOOKS_PAGE, 200));
    }
    return Promise.reject(new Error(`unexpected fetch: ${url}`));
  });
}

async function chooseBookAndSubmit() {
  await userEvent.click(searchOptionButton());
  const books = await screen.findByRole("radiogroup", { name: picker.results });
  await userEvent.click(within(books).getByRole("radio"));
  await userEvent.type(
    screen.getByRole("spinbutton", { name: addBookDialog.partNumber }),
    "{ArrowUp}",
  );
  await userEvent.click(screen.getByRole("button", { name: addBookDialog.submit }));
}

function ClosingDialog() {
  const [open, setOpen] = useState(true);
  return (
    <AddBookToSeriesDialog
      defaultPartNumber={2}
      onOpenChange={setOpen}
      open={open}
      seriesId={SERIES_ID}
    />
  );
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function linkBodies(): unknown[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "PATCH")
    .map(([, init]) => JSON.parse(String(init?.body)));
}

function searchOptionButton(): HTMLElement {
  return screen.getByRole("button", {
    name: (accessibleName) => accessibleName.startsWith(addBookDialog.optionSearchTitle),
  });
}
