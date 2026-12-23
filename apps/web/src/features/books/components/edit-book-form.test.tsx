import type { BookDetailsView, EditBookGuardKey, ReadingLossField } from "@app/shared";

import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { useAuthStore } from "@/features/auth";
import messages from "@/messages/uk.json";
import {
  createTestQueryClient,
  fireEvent,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { bookKeys } from "../api/book-keys";
import { bookViewToFormState } from "../model/book-view-to-form";
import { makeBookDetailsView, makeBookView, makeEditGuard } from "./book-details.fixtures";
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
const translatorLabel = messages.books.editionDetails.fields.translator;
const editConflict = messages.books.editConflict;
const saveLabel = messages.books.actions.save;

const SERVER_TITLE = "Останнє бажання (оновлено)";
const SERVER_TRANSLATOR = "Андрій Поритко";
const DRAFT_OWNER_ID = "user-a";
const DRAFT_KEY = `book-form-draft:user:${DRAFT_OWNER_ID}:edit:${BOOK_ID}`;

const UpdateBodySchema = z.record(z.string(), z.unknown());

type UpdateReply = "lost" | { body: unknown; status: number };

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let detailStatus: number;
let details: BookDetailsView;
let firstDetails: BookDetailsView | undefined;
let updateReplies: UpdateReply[];

function changedElsewhere(version: string): BookDetailsView {
  return makeBookDetailsView({
    editGuard: makeEditGuard({ title: `title-${version}`, translator: `translator-${version}` }),
    id: BOOK_ID,
    title: SERVER_TITLE,
    translator: SERVER_TRANSLATOR,
    updatedAt: "2026-03-01T00:00:00.000Z",
  });
}

function conflictReply(conflictKeys: EditBookGuardKey[]): UpdateReply {
  return {
    body: {
      code: "book_edit_conflict",
      details: { conflictKeys },
      message: "The book was changed after it was opened for editing",
    },
    status: 409,
  };
}

function detailRequests() {
  return fetchMock.mock.calls.filter(
    ([input, init]) => init?.method !== "PATCH" && String(input).endsWith(BOOK_ID),
  );
}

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
    if (next === "lost") return Promise.reject(new TypeError("Failed to fetch"));
    return json(next.body, next.status);
  }
  if (pathname === `/api/books/${BOOK_ID}`) {
    if (detailStatus !== 200) return json({ message: "boom" }, detailStatus);
    const answer = firstDetails ?? details;
    firstDetails = undefined;
    return json(answer);
  }
  if (pathname.startsWith("/api/genres")) return json([]);
  if (pathname === "/api/publishers/recent") return json([]);
  return json({ items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 });
}

function saveButton() {
  return screen.getByRole("button", { name: saveLabel });
}

async function saveWithEditedTitle() {
  const title = await screen.findByLabelText(titleLabel);
  await userEvent.clear(title);
  await userEvent.type(title, EDITED_TITLE);
  await userEvent.click(screen.getByRole("button", { name: messages.books.actions.save }));
}

function signInDraftOwner() {
  useAuthStore.getState().setSession("access-token", {
    createdAt: "2026-01-01T00:00:00.000Z",
    dateOfBirth: null,
    email: "a@book-nest.net",
    emailVerified: true,
    id: DRAFT_OWNER_ID,
    name: "Reader",
    nickname: null,
    role: "user",
  });
}

function storeEnglishDraft({ baseline }: { baseline?: unknown }) {
  sessionStorage.setItem(
    DRAFT_KEY,
    JSON.stringify({
      authorSelections: details.authors.map((author) => ({ ...author, kind: "catalog" })),
      baseline,
      loanContactSelection: null,
      locale: "en",
      publisherEdited: false,
      publisherQuery: "",
      publisherSelection: null,
      seriesSelection: null,
      values: { ...bookViewToFormState(details).values, title: EDITED_TITLE },
    }),
  );
}

function titleConflictRow() {
  return screen.findByRole("group", { name: titleLabel });
}

function updateBodies() {
  return fetchMock.mock.calls
    .filter(([input, init]) => init?.method === "PATCH" && String(input).endsWith(BOOK_ID))
    .map(([, init]) => UpdateBodySchema.parse(JSON.parse(String(init?.body))));
}

beforeEach(() => {
  detailStatus = 200;
  details = makeBookDetailsView({ editGuard: makeEditGuard(), id: BOOK_ID });
  firstDetails = undefined;
  sessionStorage.clear();
  updateReplies = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(reply);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  act(() => {
    useAuthStore.getState().clearSession();
  });
  sessionStorage.clear();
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
    expect(first).toEqual({ expectedEdit: { title: "title-v1" }, title: EDITED_TITLE });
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
  ])("keeps the generic save error for $label", async ({ response }) => {
    updateReplies = [response];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);

    await saveWithEditedTitle();

    expect(await screen.findByText(saveError)).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});

describe("EditBookForm when the book changes on another device", () => {
  it("keeps the typed title, adopts untouched fields and sends only the title with its original token", async () => {
    const { queryClient } = renderWithProviders(<EditBookForm id={BOOK_ID} />);
    const title = await screen.findByLabelText(titleLabel);
    await userEvent.clear(title);
    await userEvent.type(title, EDITED_TITLE);

    details = changedElsewhere("v2");
    await act(() =>
      queryClient.invalidateQueries({ exact: true, queryKey: bookKeys.detail(BOOK_ID) }),
    );

    await waitFor(() =>
      expect(screen.getByLabelText(translatorLabel, { exact: false })).toHaveValue(
        SERVER_TRANSLATOR,
      ),
    );
    expect(screen.getByLabelText(titleLabel)).toHaveValue(EDITED_TITLE);

    await userEvent.click(saveButton());

    await waitFor(() =>
      expect(updateBodies()).toEqual([
        { expectedEdit: { title: "title-v1" }, title: EDITED_TITLE },
      ]),
    );
  });

  it("keeps saving closed with a reason while nothing differs from the saved book", async () => {
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    const title = await screen.findByLabelText(titleLabel);

    expect(saveButton()).toBeDisabled();
    expect(saveButton()).toHaveAccessibleDescription(common.form.noChanges);

    await userEvent.type(title, "!");
    expect(saveButton()).toBeEnabled();

    await userEvent.type(title, "{Backspace}");
    expect(saveButton()).toBeDisabled();
  });

  it("keeps what was changed during the save as the next unsaved edit", async () => {
    let finishSave: () => void = () => undefined;
    fetchMock.mockImplementation((input, init) => {
      if (init?.method !== "PATCH" || updateBodies().length > 1) return reply(input, init);
      return new Promise((resolve) => {
        finishSave = () => {
          details = {
            ...details,
            editGuard: makeEditGuard({ title: "title-v2" }),
            title: EDITED_TITLE,
          };
          resolve(json(makeBookView({ id: BOOK_ID, title: EDITED_TITLE })));
        };
      });
    });
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await saveWithEditedTitle();
    await waitFor(() => expect(updateBodies()).toHaveLength(1));
    const translator = screen.getByLabelText(translatorLabel, { exact: false });
    expect(translator).toBeDisabled();

    fireEvent.change(translator, { target: { value: SERVER_TRANSLATOR } });
    act(() => finishSave());

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(common.form.laterInput));
    expect(translator).toHaveValue(SERVER_TRANSLATOR);
    await waitFor(() => expect(saveButton()).toBeEnabled());
    await userEvent.click(saveButton());

    await waitFor(() => expect(updateBodies()).toHaveLength(2));
    expect(updateBodies()[1]).toMatchObject({ translator: SERVER_TRANSLATOR });
    expect(updateBodies()[1]).not.toHaveProperty("title");
  });

  it("shows both values, focuses the notice and blocks saving until the conflict is resolved", async () => {
    updateReplies = [conflictReply(["title"])];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await screen.findByLabelText(titleLabel);
    details = changedElsewhere("v2");

    await saveWithEditedTitle();

    expect(await screen.findByRole("heading", { name: editConflict.title })).toHaveFocus();
    const row = within(await titleConflictRow());
    expect(await row.findByText(SERVER_TITLE)).toBeInTheDocument();
    expect(row.getByText(EDITED_TITLE)).toBeInTheDocument();
    expect(row.getByRole("button", { name: editConflict.keepCurrent })).toHaveAccessibleDescription(
      SERVER_TITLE,
    );
    expect(row.getByRole("button", { name: editConflict.useMine })).toHaveAccessibleDescription(
      EDITED_TITLE,
    );
    expect(saveButton()).toBeDisabled();
    expect(updateBodies()).toHaveLength(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("resends my value with the fresh token only after another explicit save", async () => {
    updateReplies = [conflictReply(["title"])];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await screen.findByLabelText(titleLabel);
    details = changedElsewhere("v2");
    await saveWithEditedTitle();
    const row = within(await titleConflictRow());
    await row.findByText(SERVER_TITLE);

    await userEvent.click(row.getByRole("button", { name: editConflict.useMine }));

    expect(screen.queryByRole("heading", { name: editConflict.title })).not.toBeInTheDocument();
    expect(updateBodies()).toHaveLength(1);
    expect(saveButton()).toBeEnabled();
    expect(saveButton()).toHaveFocus();

    await userEvent.click(saveButton());

    await waitFor(() => expect(updateBodies()).toHaveLength(2));
    expect(updateBodies()[1]).toEqual({
      expectedEdit: { title: "title-v2" },
      title: EDITED_TITLE,
    });
  });

  it("adopts the current value and drops my change when the current one is kept", async () => {
    updateReplies = [conflictReply(["title"])];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await screen.findByLabelText(titleLabel);
    details = changedElsewhere("v2");
    await saveWithEditedTitle();
    const row = within(await titleConflictRow());
    await row.findByText(SERVER_TITLE);

    await userEvent.click(row.getByRole("button", { name: editConflict.keepCurrent }));

    await waitFor(() => expect(screen.getByLabelText(titleLabel)).toHaveValue(SERVER_TITLE));
    expect(saveButton()).toBeDisabled();
    expect(saveButton()).toHaveAccessibleDescription(common.form.noChanges);
    expect(updateBodies()).toHaveLength(1);
  });

  it("repeats the review when the book changes again before the second save", async () => {
    updateReplies = [conflictReply(["title"]), conflictReply(["title"])];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await screen.findByLabelText(titleLabel);
    details = changedElsewhere("v2");
    await saveWithEditedTitle();
    const firstRow = within(await titleConflictRow());
    await firstRow.findByText(SERVER_TITLE);
    await userEvent.click(firstRow.getByRole("button", { name: editConflict.useMine }));

    details = { ...changedElsewhere("v3"), title: "Третя назва" };
    await userEvent.click(saveButton());

    const secondRow = within(await titleConflictRow());
    expect(await secondRow.findByText("Третя назва")).toBeInTheDocument();
    await userEvent.click(secondRow.getByRole("button", { name: editConflict.useMine }));
    await userEvent.click(saveButton());

    await waitFor(() => expect(updateBodies()).toHaveLength(3));
    expect(updateBodies()[2]).toEqual({
      expectedEdit: { title: "title-v3" },
      title: EDITED_TITLE,
    });
  });

  it("says that the latest data failed to load and keeps the focus on another try", async () => {
    updateReplies = [conflictReply(["title"])];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await screen.findByLabelText(titleLabel);
    detailStatus = 500;
    await saveWithEditedTitle();
    expect(await screen.findByText(messages.common.filters.loadError)).toBeInTheDocument();

    detailStatus = 200;
    details = changedElsewhere("v2");
    await userEvent.click(screen.getByRole("button", { name: editConflict.review }));

    expect(await within(await titleConflictRow()).findByText(SERVER_TITLE)).toBeInTheDocument();
    expect(screen.queryByText(messages.common.filters.loadError)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: editConflict.title })).toHaveFocus();
  });

  it("shows the not-found state when the conflicting book is gone", async () => {
    updateReplies = [conflictReply(["title"])];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await screen.findByLabelText(titleLabel);
    detailStatus = 404;

    await saveWithEditedTitle();

    expect(
      await screen.findByRole("heading", { name: editState.notFoundTitle }),
    ).toBeInTheDocument();
  });
});

describe("EditBookForm when the answer to a save is lost", () => {
  it("finishes as saved when the book already carries the changes", async () => {
    updateReplies = ["lost"];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await screen.findByLabelText(titleLabel);
    details = { ...details, title: EDITED_TITLE };

    await saveWithEditedTitle();

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(messages.books.submit.editSuccess),
    );
    expect(updateBodies()).toHaveLength(1);
  });

  it("keeps what was typed after the save when a later check finds the first one", async () => {
    updateReplies = ["lost"];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await saveWithEditedTitle();
    const check = await screen.findByRole("button", { name: common.outcome.check });
    const translator = screen.getByLabelText(translatorLabel, { exact: false });
    await userEvent.clear(translator);
    await userEvent.type(translator, SERVER_TRANSLATOR);

    details = {
      ...details,
      editGuard: makeEditGuard({ title: "title-v2" }),
      title: EDITED_TITLE,
    };
    await userEvent.click(check);

    await waitFor(() =>
      expect(screen.queryByText(common.outcome.unresolved)).not.toBeInTheDocument(),
    );
    expect(translator).toHaveValue(SERVER_TRANSLATOR);

    await userEvent.click(saveButton());

    await waitFor(() => expect(updateBodies()).toHaveLength(2));
    expect(updateBodies()[1]).toMatchObject({ translator: SERVER_TRANSLATOR });
    expect(updateBodies()[1]).not.toHaveProperty("title");
  });

  it("keeps the typed title and leaves another save open when nothing was saved", async () => {
    updateReplies = ["lost"];
    renderWithProviders(<EditBookForm id={BOOK_ID} />);

    await saveWithEditedTitle();

    expect(await screen.findByText(common.outcome.unresolved)).toBeInTheDocument();
    expect(screen.getByLabelText(titleLabel)).toHaveValue(EDITED_TITLE);
    expect(saveButton()).toBeEnabled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("EditBookForm without an edit guard", () => {
  it("waits for fresh details instead of opening on a cached copy without the guard", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(bookKeys.detail(BOOK_ID), makeBookDetailsView({ id: BOOK_ID }));
    renderWithProviders(<EditBookForm id={BOOK_ID} />, { queryClient });

    expect(screen.queryByLabelText(titleLabel)).not.toBeInTheDocument();
    await userEvent.type(await screen.findByLabelText(titleLabel), "!");

    expect(screen.queryByText(editConflict.title)).not.toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
  });

  it("keeps saving disabled and asks for the details again", async () => {
    details = makeBookDetailsView({ id: BOOK_ID });
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await screen.findByLabelText(titleLabel);

    await waitFor(() => expect(detailRequests()).toHaveLength(2));
    await userEvent.type(screen.getByLabelText(titleLabel), "!");

    expect(saveButton()).toBeDisabled();
  });

  it("enables saving once the refetched details carry the guard", async () => {
    firstDetails = makeBookDetailsView({ id: BOOK_ID });
    renderWithProviders(<EditBookForm id={BOOK_ID} />);
    await screen.findByLabelText(titleLabel);
    await waitFor(() => expect(detailRequests()).toHaveLength(2));
    await userEvent.type(screen.getByLabelText(titleLabel), "!");

    await waitFor(() => expect(saveButton()).toBeEnabled());
  });
});

describe("EditBookForm with a restored draft", () => {
  it("asks to review a draft that has no baseline before it can be saved", async () => {
    storeEnglishDraft({});
    signInDraftOwner();
    renderWithProviders(<EditBookForm id={BOOK_ID} />);

    const row = within(await titleConflictRow());
    expect(row.getByText(details.title)).toBeInTheDocument();
    expect(row.getByText(EDITED_TITLE)).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();

    await userEvent.click(row.getByRole("button", { name: editConflict.useMine }));
    await userEvent.click(saveButton());

    await waitFor(() =>
      expect(updateBodies()).toEqual([
        { expectedEdit: { title: "title-v1" }, title: EDITED_TITLE },
      ]),
    );
  });

  it("saves a draft against the token it was started with", async () => {
    storeEnglishDraft({
      baseline: {
        guard: makeEditGuard({ title: "title-v0" }),
        values: bookViewToFormState(details).values,
      },
    });
    signInDraftOwner();
    renderWithProviders(<EditBookForm id={BOOK_ID} />);

    expect(await screen.findByLabelText(titleLabel)).toHaveValue(EDITED_TITLE);
    expect(screen.queryByRole("heading", { name: editConflict.title })).not.toBeInTheDocument();
    await userEvent.click(saveButton());

    await waitFor(() =>
      expect(updateBodies()).toEqual([
        { expectedEdit: { title: "title-v0" }, title: EDITED_TITLE },
      ]),
    );
  });

  it("keeps a draft of a book that was saved elsewhere since", async () => {
    storeEnglishDraft({
      baseline: { guard: makeEditGuard(), values: bookViewToFormState(details).values },
    });
    details = { ...changedElsewhere("v2"), updatedAt: "2026-04-01T00:00:00.000Z" };
    signInDraftOwner();
    renderWithProviders(<EditBookForm id={BOOK_ID} />);

    expect(await screen.findByLabelText(titleLabel)).toHaveValue(EDITED_TITLE);
    expect(screen.getByLabelText(translatorLabel, { exact: false })).toHaveValue(SERVER_TRANSLATOR);
  });
});
