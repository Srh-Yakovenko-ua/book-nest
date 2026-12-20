import "@testing-library/jest-dom/vitest";
import type { Nullable } from "@app/shared";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/sonner";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import {
  createTestQueryClient,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { relationshipKeys } from "../api/relationship-keys";
import { RELATIONSHIP_FIXTURE } from "../model/relationships.fixtures";
import { RemoveRelationshipBookStateDialog } from "./remove-relationship-book-state-dialog";

type SentRequest = { method: string; path: string };

const copy = messages.relationships;
const removeDialog = copy.removeBookStateDialog;

const BOOK = RELATIONSHIP_FIXTURE.book;
const RELATIONSHIP_ID = RELATIONSHIP_FIXTURE.relationshipId;

const TITLE = "Прибрати подробиці стосунку?";

const BOOK_STATE_PATH = `/api/character-relationships/${RELATIONSHIP_ID}/books/${BOOK.id}`;

const PROBE_KEY = [...relationshipKeys.all, "probe"];

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function deferredResponse() {
  let release: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

function renderDialog(bookTitle: Nullable<string> = BOOK.title) {
  const onClose = vi.fn<() => void>();
  const onRemoved = vi.fn<() => void>();
  const queryClient = createTestQueryClient();
  queryClient.setQueryDefaults(PROBE_KEY, { gcTime: Infinity });
  queryClient.setQueryData(PROBE_KEY, { marker: "relationships" });
  renderWithProviders(
    <>
      <RemoveRelationshipBookStateDialog
        bookId={BOOK.id}
        bookTitle={bookTitle}
        onClose={onClose}
        onRemoved={onRemoved}
        open
        relationshipId={RELATIONSHIP_ID}
      />
      <Toaster />
    </>,
    { queryClient },
  );
  return { onClose, onRemoved, queryClient };
}

function sentRequests(): SentRequest[] {
  return fetchMock.mock.calls.map(([input, init]) => ({
    method: (init?.method ?? "GET").toUpperCase(),
    path: new URL(String(input), "http://localhost").pathname,
  }));
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "DELETE" && pathname === BOOK_STATE_PATH) {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.reject(new Error(`unexpected ${method} ${pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("RemoveRelationshipBookStateDialog", () => {
  it("explains that only this book's details go while the relationship stays", async () => {
    renderDialog();

    expect(await screen.findByRole("alertdialog", { name: TITLE })).toHaveAccessibleDescription(
      removeDialog.description,
    );
  });

  it("names the book whose details are removed", async () => {
    renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: TITLE });

    expect(within(dialog).getByText("Книга: «Останнє бажання».")).toBeInTheDocument();
  });

  it("leaves out the book line when the book title is unknown", async () => {
    renderDialog(null);

    const dialog = await screen.findByRole("alertdialog", { name: TITLE });

    expect(within(dialog).queryByText(/^Книга:/)).not.toBeInTheDocument();
  });

  it("offers removing from the book, not deleting everywhere", async () => {
    renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: TITLE });

    expect(
      within(dialog).getByRole("button", { name: removeDialog.confirmAction }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: copy.deleteDialog.confirmAction }),
    ).not.toBeInTheDocument();
  });

  it("closes, admits an unknown outcome and refreshes relationships when the server fails", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 500 })));
    const { onClose, onRemoved, queryClient } = renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: TITLE });
    await userEvent.click(within(dialog).getByRole("button", { name: removeDialog.confirmAction }));

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onRemoved).not.toHaveBeenCalled();
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(queryClient.getQueryState(PROBE_KEY)?.isInvalidated).toBe(true);
  });

  it("keeps the dialog open with an inline error when the server rejects the removal", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 422 })));
    const { onClose, onRemoved } = renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: TITLE });
    await userEvent.click(within(dialog).getByRole("button", { name: removeDialog.confirmAction }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      copy.toast.removeBookStateError,
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(onRemoved).not.toHaveBeenCalled();
  });

  it("removes only the details of that book", async () => {
    const { onRemoved } = renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: TITLE });
    await userEvent.click(within(dialog).getByRole("button", { name: removeDialog.confirmAction }));
    await waitFor(() => expect(onRemoved).toHaveBeenCalledOnce());

    expect(sentRequests()).toEqual([{ method: "DELETE", path: BOOK_STATE_PATH }]);
  });

  it("sends one removal when the confirmation is clicked twice", async () => {
    const pendingRemoval = deferredResponse();
    fetchMock.mockImplementation(() => pendingRemoval.promise);
    const { onRemoved } = renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: TITLE });
    await userEvent.dblClick(
      within(dialog).getByRole("button", { name: removeDialog.confirmAction }),
    );
    pendingRemoval.release(new Response(null, { status: 204 }));
    await waitFor(() => expect(onRemoved).toHaveBeenCalledOnce());

    expect(sentRequests()).toEqual([{ method: "DELETE", path: BOOK_STATE_PATH }]);
  });
});
