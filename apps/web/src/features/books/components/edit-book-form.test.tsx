import type { ReadingLossField } from "@app/shared";

import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { bookKeys } from "../api/book-keys";
import { makeBookDetailsView, makeBookView } from "./book-details.fixtures";
import { EditBookForm } from "./edit-book-form";

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}));

const BOOK_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TYPED_ORIGINAL_TITLE = "Ostatnie zyczenie, wydanie drugie";
const EDITED_TITLE = "The Last Wish, second edition";

const common = messages.common;
const editState = messages.books.editState;
const editConfirm = messages.books.editConfirm;
const readingLoss = editConfirm.readingLoss;
const ratingLossText = readingLoss.description.replace("{fields}", readingLoss.fields.rating);
const bothLossesText = readingLoss.description.replace(
  "{fields}",
  `${readingLoss.fields.rating} і ${readingLoss.fields.impression}`,
);
const saveError = messages.books.submit.editError;
const originalTitleLabel = messages.books.editionDetails.fields.originalTitle;
const titleLabel = messages.books.fields.title;

const UpdateBodySchema = z.record(z.string(), z.unknown());

type UpdateReply = { body: unknown; status: number };

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let detailStatus: number;
let updateReplies: UpdateReply[];

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function readingLossConflict(losses: ReadingLossField[]): UpdateReply {
  return {
    body: {
      code: "READING_STATUS_UNCONFIRMED_LOSS",
      details: { unconfirmedLosses: losses },
      message: "Unconfirmed reading data loss",
    },
    status: 409,
  };
}

function reply(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { pathname } = new URL(String(input), "http://localhost");
  if (pathname === `/api/books/${BOOK_ID}` && init?.method === "PATCH") {
    const next = updateReplies.shift() ?? { body: makeBookView({ id: BOOK_ID }), status: 200 };
    return json(next.body, next.status);
  }
  if (pathname === `/api/books/${BOOK_ID}`) {
    if (detailStatus !== 200) return json({ message: "boom" }, detailStatus);
    return json(makeBookDetailsView({ id: BOOK_ID }));
  }
  if (pathname.startsWith("/api/genres")) return json([]);
  if (pathname === "/api/publishers/recent") return json([]);
  return json({ items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 });
}

async function saveWithEditedTitle() {
  const title = await screen.findByLabelText(titleLabel);
  await userEvent.clear(title);
  await userEvent.type(title, EDITED_TITLE);
  await userEvent.click(screen.getByRole("button", { name: messages.books.actions.save }));
}

function updateBodies() {
  return fetchMock.mock.calls
    .filter(([input, init]) => init?.method === "PATCH" && String(input).endsWith(BOOK_ID))
    .map(([, init]) => UpdateBodySchema.parse(JSON.parse(String(init?.body))));
}

beforeEach(() => {
  detailStatus = 200;
  updateReplies = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(reply);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("EditBookForm", () => {
  it("keeps unsaved input and shows the refresh banner when a refetch fails", async () => {
    const { queryClient } = renderWithProviders(<EditBookForm id={BOOK_ID} />);
    const originalTitle = await screen.findByLabelText(originalTitleLabel, { exact: false });
    await userEvent.clear(originalTitle);
    await userEvent.type(originalTitle, TYPED_ORIGINAL_TITLE);

    detailStatus = 500;
    await act(() =>
      queryClient.invalidateQueries({ exact: true, queryKey: bookKeys.detail(BOOK_ID) }),
    );

    expect(await screen.findByText(common.refetchError)).toBeInTheDocument();
    expect(screen.getByLabelText(originalTitleLabel, { exact: false })).toHaveValue(
      TYPED_ORIGINAL_TITLE,
    );
  });

  it("moves focus to the title field when a retried first load succeeds", async () => {
    detailStatus = 500;
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await screen.findByRole("heading", { name: editState.errorTitle });

    detailStatus = 200;
    await userEvent.click(screen.getByRole("button", { name: common.retry }));

    expect(await screen.findByLabelText(titleLabel)).toHaveFocus();
  });
});

describe("EditBookForm when saving would drop reading data", () => {
  it("asks to confirm the reported loss instead of showing the save error", async () => {
    updateReplies = [readingLossConflict(["rating"])];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);

    await saveWithEditedTitle();

    const dialog = await screen.findByRole("alertdialog", { name: readingLoss.title });
    expect(within(dialog).getByText(ratingLossText)).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("keeps the edited fields and sends nothing more when the loss is declined", async () => {
    updateReplies = [readingLossConflict(["rating"])];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);

    await saveWithEditedTitle();
    const dialog = await screen.findByRole("alertdialog", { name: readingLoss.title });
    await userEvent.click(within(dialog).getByRole("button", { name: editConfirm.cancel }));

    expect(updateBodies()).toHaveLength(1);
    expect(screen.getByLabelText(titleLabel)).toHaveValue(EDITED_TITLE);
  });

  it("resends the same changes with the rating loss confirmed", async () => {
    updateReplies = [readingLossConflict(["rating"])];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);

    await saveWithEditedTitle();
    const dialog = await screen.findByRole("alertdialog", { name: readingLoss.title });
    await userEvent.click(within(dialog).getByRole("button", { name: editConfirm.confirm }));

    await waitFor(() => expect(updateBodies()).toHaveLength(2));
    const [first, second] = updateBodies();
    expect(first).toMatchObject({ title: EDITED_TITLE });
    expect(first).not.toHaveProperty("confirmedLosses");
    expect(second).toEqual({ ...first, confirmedLosses: ["rating"] });
  });

  it("asks again for a newly reported loss and then confirms both losses", async () => {
    updateReplies = [readingLossConflict(["rating"]), readingLossConflict(["impression"])];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);

    await saveWithEditedTitle();
    const firstDialog = await screen.findByRole("alertdialog", { name: readingLoss.title });
    await userEvent.click(within(firstDialog).getByRole("button", { name: editConfirm.confirm }));
    expect(await screen.findByText(bothLossesText)).toBeInTheDocument();
    const secondDialog = screen.getByRole("alertdialog", { name: readingLoss.title });
    await userEvent.click(within(secondDialog).getByRole("button", { name: editConfirm.confirm }));

    await waitFor(() => expect(updateBodies()).toHaveLength(3));
    expect(updateBodies()[2]).toHaveProperty("confirmedLosses", ["rating", "impression"]);
  });

  it.each([
    {
      label: "a conflict without a code",
      response: { body: { message: "Conflict" }, status: 409 },
    },
    {
      label: "a loss conflict without details",
      response: {
        body: { code: "READING_STATUS_UNCONFIRMED_LOSS", message: "Unconfirmed loss" },
        status: 409,
      },
    },
    { label: "a server failure", response: { body: { message: "boom" }, status: 500 } },
  ])("keeps the generic save error for $label", async ({ response }) => {
    updateReplies = [response];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);

    await saveWithEditedTitle();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(saveError));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
