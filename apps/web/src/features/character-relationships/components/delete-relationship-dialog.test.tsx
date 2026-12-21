import "@testing-library/jest-dom/vitest";
import { toast } from "sonner";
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
import {
  makeEditableBookState,
  makeEditableRelationship,
  RELATIONSHIP_FIXTURE,
} from "../model/relationships.fixtures";
import { DeleteRelationshipDialog } from "./delete-relationship-dialog";

type SentRequest = { method: string; path: string };

const copy = messages.relationships;
const deleteDialog = copy.deleteDialog;

const RELATIONSHIP_ID = RELATIONSHIP_FIXTURE.relationshipId;

const PATHS = {
  editable: `/api/character-relationships/${RELATIONSHIP_ID}/edit`,
  relationship: `/api/character-relationships/${RELATIONSHIP_ID}`,
} as const;

const RELATIONSHIP = makeEditableRelationship({
  bookStates: [
    makeEditableBookState({ bookId: RELATIONSHIP_FIXTURE.book.id, id: "state-1" }),
    makeEditableBookState({ bookId: RELATIONSHIP_FIXTURE.secondBook.id, id: "state-2" }),
  ],
});

const PROBE_KEY = [...relationshipKeys.all, "probe"];

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function deferredResponse() {
  let release: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function renderDialog() {
  const onClose = vi.fn<() => void>();
  const onDeleted = vi.fn<() => void>();
  const queryClient = createTestQueryClient();
  queryClient.setQueryDefaults(PROBE_KEY, { gcTime: Infinity });
  queryClient.setQueryData(PROBE_KEY, { marker: "relationships" });
  renderWithProviders(
    <>
      <DeleteRelationshipDialog
        onClose={onClose}
        onDeleted={onDeleted}
        open
        relationshipId={RELATIONSHIP_ID}
      />
      <Toaster />
    </>,
    { queryClient },
  );
  return { onClose, onDeleted, queryClient };
}

function writeRequests(): SentRequest[] {
  return fetchMock.mock.calls.flatMap(([input, init]) => {
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "GET") return [];
    return [{ method, path: new URL(String(input), "http://localhost").pathname }];
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const { pathname } = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "GET" && pathname === PATHS.editable) {
      return Promise.resolve(jsonResponse(RELATIONSHIP));
    }
    if (method === "DELETE" && pathname === PATHS.relationship) {
      return Promise.resolve(jsonResponse({ bookStateCount: 2, id: RELATIONSHIP_ID }));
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

describe("DeleteRelationshipDialog", () => {
  it("warns that the relationship goes from every book without naming either character", async () => {
    renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: deleteDialog.confirmTitle });

    expect(within(dialog).getByText(deleteDialog.descriptionUnknown)).toBeInTheDocument();
    expect(within(dialog).getByText(deleteDialog.irreversible)).toBeInTheDocument();
    expect(
      within(dialog).queryByText(RELATIONSHIP_FIXTURE.geralt.name, { exact: false }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByText(RELATIONSHIP_FIXTURE.ciri.name, { exact: false }),
    ).not.toBeInTheDocument();
  });

  it("asks without reading the record or counting its books", async () => {
    renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: deleteDialog.confirmTitle });

    expect(within(dialog).queryByText(/\d/)).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deletes the whole relationship rather than one book's details", async () => {
    const { onClose, onDeleted } = renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: deleteDialog.confirmTitle });
    await userEvent.click(within(dialog).getByRole("button", { name: deleteDialog.confirmAction }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());

    expect(onDeleted).toHaveBeenCalledOnce();
    expect(writeRequests()).toEqual([{ method: "DELETE", path: PATHS.relationship }]);
  });

  it("asks whether to delete the relationship", async () => {
    renderDialog();

    expect(
      await screen.findByRole("alertdialog", { name: "Видалити стосунок?" }),
    ).toBeInTheDocument();
  });

  it("closes, admits an unknown outcome and refreshes relationships when the server fails", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const method = (init?.method ?? "GET").toUpperCase();
      return Promise.resolve(
        method === "DELETE" ? jsonResponse({ message: "boom" }, 503) : jsonResponse(RELATIONSHIP),
      );
    });
    const { onClose, onDeleted, queryClient } = renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: deleteDialog.confirmTitle });
    await userEvent.click(within(dialog).getByRole("button", { name: deleteDialog.confirmAction }));

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(queryClient.getQueryState(PROBE_KEY)?.isInvalidated).toBe(true);
  });

  it("keeps the dialog open with an inline error when the server rejects the delete", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const method = (init?.method ?? "GET").toUpperCase();
      return Promise.resolve(
        method === "DELETE" ? jsonResponse({ message: "nope" }, 422) : jsonResponse(RELATIONSHIP),
      );
    });
    const { onClose, onDeleted } = renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: deleteDialog.confirmTitle });
    await userEvent.click(within(dialog).getByRole("button", { name: deleteDialog.confirmAction }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(copy.toast.deleteError);
    expect(onClose).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("sends one delete when the confirmation is clicked twice", async () => {
    const pendingDelete = deferredResponse();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const method = (init?.method ?? "GET").toUpperCase();
      return method === "DELETE"
        ? pendingDelete.promise
        : Promise.resolve(jsonResponse(RELATIONSHIP));
    });
    const { onDeleted } = renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: deleteDialog.confirmTitle });
    await userEvent.dblClick(
      within(dialog).getByRole("button", { name: deleteDialog.confirmAction }),
    );
    pendingDelete.release(jsonResponse({ bookStateCount: 2, id: RELATIONSHIP_ID }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());

    expect(writeRequests()).toEqual([{ method: "DELETE", path: PATHS.relationship }]);
  });

  it("confirms the deletion with a success toast", async () => {
    renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: deleteDialog.confirmTitle });
    await userEvent.click(within(dialog).getByRole("button", { name: deleteDialog.confirmAction }));

    expect(await screen.findByText(copy.toast.deleted)).toBeInTheDocument();
  });

  it("only closes after a deletion that finishes after the user signed out", async () => {
    const pendingDelete = deferredResponse();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const method = (init?.method ?? "GET").toUpperCase();
      return method === "DELETE"
        ? pendingDelete.promise
        : Promise.resolve(jsonResponse(RELATIONSHIP));
    });
    const { onClose, onDeleted } = renderDialog();
    const dialog = await screen.findByRole("alertdialog", { name: deleteDialog.confirmTitle });
    await userEvent.click(within(dialog).getByRole("button", { name: deleteDialog.confirmAction }));

    clearRecoveryFeedback();
    pendingDelete.release(jsonResponse({ bookStateCount: 2, id: RELATIONSHIP_ID }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    toast("Toast queue flushed");
    await screen.findByText("Toast queue flushed");

    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.queryByText(copy.toast.deleted)).not.toBeInTheDocument();
  });
});
