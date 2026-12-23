import { createTranslator } from "next-intl";
import { act, useState } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}));

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { BookListMembershipDialog } from "./book-list-membership-dialog";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LISTS_PATH = `/api/books/${BOOK_ID}/lists`;
const FANTASY_LIST = {
  bookCount: 4,
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  isMember: true,
  name: "Фентезі",
};
const CLASSICS_LIST = {
  bookCount: 7,
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  isMember: true,
  name: "Класика",
};

const SUMMER_LIST = {
  bookCount: 1,
  id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  isMember: true,
  name: "На літо",
};

const listDialog = messages.books.library.listDialog;
const form = messages.common.form;
const actionToast = messages.books.details.actions.toast;
const translateFilters = createTranslator({ locale: "uk", messages, namespace: "common.filters" });

const fetchMock = vi.fn();
const onSuccess = vi.fn();

let respondToRead: () => Response;
let respondToSave: () => Promise<Response> | Response;

function deferredResponse() {
  let release: (response: Response) => void = () => undefined;
  const response = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { release, response };
}

async function dropClassicsAndSave() {
  renderWithProviders(<MembershipDialog />);
  await userEvent.click(
    await screen.findByRole("button", { name: removeListLabel(CLASSICS_LIST.name) }),
  );
  await userEvent.click(screen.getByRole("button", { name: form.save }));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function MembershipDialog() {
  const [open, setOpen] = useState(true);
  return (
    <BookListMembershipDialog
      bookId={BOOK_ID}
      onOpenChange={setOpen}
      onSuccess={onSuccess}
      open={open}
    />
  );
}

function removeListLabel(name: string): string {
  return translateFilters("removeOption", { label: name });
}

function saveRequests(): unknown[] {
  return fetchMock.mock.calls
    .filter(([, init]) => String(init?.method ?? "GET").toUpperCase() === "PUT")
    .map(([, init]) => (typeof init?.body === "string" ? JSON.parse(init.body) : null));
}

async function startHeldSave() {
  const save = deferredResponse();
  respondToSave = () => save.response;
  await dropClassicsAndSave();
  const saveButton = screen.getByRole("button", { name: form.save });
  await waitFor(() => expect(saveRequests()).toHaveLength(1));
  await waitFor(() => expect(saveButton).toBeDisabled());
}

beforeEach(() => {
  respondToRead = () => jsonResponse({ lists: [FANTASY_LIST, CLASSICS_LIST] });
  respondToSave = () =>
    jsonResponse({ lists: [FANTASY_LIST, { ...CLASSICS_LIST, isMember: false }] });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.pathname === LISTS_PATH && method === "GET") return Promise.resolve(respondToRead());
    if (url.pathname === LISTS_PATH && method === "PUT") return Promise.resolve(respondToSave());
    return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("BookListMembershipDialog while saving", () => {
  it("marks the dialog busy and locks the list picker, list creation and cancel", async () => {
    await startHeldSave();

    expect(screen.getByText(form.saving)).toBeInTheDocument();
    expect(screen.getByLabelText(listDialog.listsLabel)).toBeDisabled();
    expect(screen.getByRole("button", { name: listDialog.createList })).toBeDisabled();
    expect(screen.getByRole("button", { name: form.cancel })).toBeDisabled();
  });

  it("stays open when Escape is pressed during the save", async () => {
    await startHeldSave();

    await userEvent.keyboard("{Escape}");

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("reports success once and closes after a double-clicked save", async () => {
    const save = deferredResponse();
    respondToSave = () => save.response;
    renderWithProviders(<MembershipDialog />);
    await userEvent.click(
      await screen.findByRole("button", { name: removeListLabel(CLASSICS_LIST.name) }),
    );

    await userEvent.dblClick(screen.getByRole("button", { name: form.save }));
    await waitFor(() => expect(saveRequests()).toHaveLength(1));
    await act(async () => {
      save.release(jsonResponse({ lists: [FANTASY_LIST, { ...CLASSICS_LIST, isMember: false }] }));
    });

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(saveRequests()).toEqual([{ listIds: [FANTASY_LIST.id], newLists: [] }]);
  });
});

describe("BookListMembershipDialog after a failed save", () => {
  it("unlocks the form and keeps the chosen lists", async () => {
    respondToSave = () => jsonResponse({ message: "Rejected" }, 400);
    await dropClassicsAndSave();

    expect(await screen.findByRole("alert")).toHaveTextContent(actionToast.error);
    expect(toast.error).not.toHaveBeenCalled();
    const save = screen.getByRole("button", { name: form.save });
    await waitFor(() => expect(save).toBeEnabled());
    expect(screen.getByLabelText(listDialog.listsLabel)).toBeEnabled();
    expect(
      screen.getByRole("button", { name: removeListLabel(FANTASY_LIST.name) }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: removeListLabel(CLASSICS_LIST.name) }),
    ).not.toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});

describe("BookListMembershipDialog reading the lists", () => {
  it("offers a retry when the lists did not load and recovers", async () => {
    respondToRead = () => jsonResponse({ message: "boom" }, 400);
    renderWithProviders(<MembershipDialog />);

    expect(await screen.findByRole("alert")).toHaveTextContent(form.errors.load);

    respondToRead = () => jsonResponse({ lists: [FANTASY_LIST, CLASSICS_LIST] });
    await userEvent.click(screen.getByRole("button", { name: messages.books.singlePicker.retry }));

    expect(
      await screen.findByRole("button", { name: removeListLabel(FANTASY_LIST.name) }),
    ).toBeInTheDocument();
  });

  it("keeps the draft when a refetch changes the members and saves only the difference", async () => {
    const { queryClient } = renderWithProviders(<MembershipDialog />);
    await userEvent.click(
      await screen.findByRole("button", { name: removeListLabel(CLASSICS_LIST.name) }),
    );

    respondToRead = () => jsonResponse({ lists: [FANTASY_LIST, CLASSICS_LIST, SUMMER_LIST] });
    await act(() => queryClient.invalidateQueries());

    expect(
      screen.queryByRole("button", { name: removeListLabel(CLASSICS_LIST.name) }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: form.save }));

    await waitFor(() => expect(saveRequests()).toHaveLength(1));
    expect(saveRequests()).toEqual([{ listIds: [FANTASY_LIST.id, SUMMER_LIST.id], newLists: [] }]);
  });

  it("confirms a save with an unread answer from the current lists", async () => {
    respondToSave = () => {
      respondToRead = () =>
        jsonResponse({ lists: [FANTASY_LIST, { ...CLASSICS_LIST, isMember: false }] });
      return jsonResponse({ message: "boom" }, 500);
    };
    await dropClassicsAndSave();

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(saveRequests()).toHaveLength(1);
  });
});

describe("BookListMembershipDialog unchanged selection", () => {
  it("keeps Save disabled when the same lists are picked again in another order", async () => {
    renderWithProviders(<MembershipDialog />);
    await userEvent.click(
      await screen.findByRole("button", { name: removeListLabel(FANTASY_LIST.name) }),
    );
    const save = screen.getByRole("button", { name: form.save });
    expect(save).toBeEnabled();

    await userEvent.click(screen.getByLabelText(listDialog.listsLabel));
    await userEvent.click(await screen.findByRole("option", { name: FANTASY_LIST.name }));

    expect(save).toBeDisabled();
    await userEvent.click(save);
    expect(saveRequests()).toEqual([]);
    expect(onSuccess).not.toHaveBeenCalled();
  });
});

describe("BookListMembershipDialog initial focus", () => {
  it("focuses the dialog itself on open and keeps it there once the lists load", async () => {
    renderWithProviders(<MembershipDialog />);
    const dialog = await screen.findByRole("dialog", { name: listDialog.title });

    await screen.findByRole("button", { name: removeListLabel(FANTASY_LIST.name) });

    await waitFor(() => expect(dialog).toHaveFocus());
  });
});
