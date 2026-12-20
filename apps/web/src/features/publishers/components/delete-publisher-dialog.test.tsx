import "@testing-library/jest-dom/vitest";

import type { PublisherLinkedBookCounts } from "@app/shared";
import type { ReactNode } from "react";

import { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { publisherKeys } from "../api/publisher-keys";
import { publisherArrival } from "../model/publisher-arrival";
import { DeletePublisherDialog } from "./delete-publisher-dialog";

const { pushMock, replaceMock } = vi.hoisted(() => ({ pushMock: vi.fn(), replaceMock: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  usePathname: () => "/publishers/publisher-1",
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
}));

const deleteDialog = messages.publishers.details.deleteDialog;
const UNUSED: PublisherLinkedBookCounts = { activeBookCount: 0, trashedBookCount: 0 };

const fetchMock = vi.fn();

let respondToDelete: () => Response;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function renderDialog({
  booksCount = 0,
  linkedBookCounts = UNUSED,
  onOpenChange = vi.fn(),
}: {
  booksCount?: number;
  linkedBookCounts?: PublisherLinkedBookCounts;
  onOpenChange?: (open: boolean) => void;
} = {}) {
  return renderWithProviders(
    <DeletePublisherDialog
      booksCount={booksCount}
      linkedBookCounts={linkedBookCounts}
      onCloseAutoFocus={vi.fn()}
      onOpenChange={onOpenChange}
      open
      publisherId="publisher-1"
      publisherName="Vivat"
    />,
  );
}

beforeEach(() => {
  publisherArrival.collection.consumeHeadingFocus();
  respondToDelete = () => new Response(null, { status: 204 });

  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    if (method === "DELETE") return Promise.resolve(respondToDelete());
    return Promise.reject(new Error(`unexpected ${method} ${String(input)}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeletePublisherDialog", () => {
  it("deletes an unused publisher and replaces the route with the list", async () => {
    renderDialog();

    expect(screen.getByText(deleteDialog.title)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: deleteDialog.confirm }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(messages.publishers.details.toast.deleted),
    );
    expect(replaceMock).toHaveBeenCalledWith("/publishers");
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("blocks a publisher with active books and links to its books", () => {
    renderDialog({ booksCount: 3, linkedBookCounts: { activeBookCount: 3, trashedBookCount: 0 } });

    expect(screen.getByText(deleteDialog.blockedTitle)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: deleteDialog.confirm })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: deleteDialog.viewBooks })).toHaveAttribute(
      "href",
      "/books?publisher=publisher-1",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks a publisher whose only books are in Trash and links to Trash", () => {
    renderDialog({ linkedBookCounts: { activeBookCount: 0, trashedBookCount: 2 } });

    expect(screen.getByText(deleteDialog.blockedTitle)).toBeInTheDocument();
    expect(screen.getByText(deleteDialog.trashedBooks)).toBeInTheDocument();
    expect(screen.getByText(deleteDialog.retainedNote)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: deleteDialog.confirm })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: deleteDialog.openTrash })).toHaveAttribute(
      "href",
      "/trash?type=book",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("switches to the blocked state with the fresh counts when the server refuses", async () => {
    respondToDelete = () =>
      jsonResponse(
        {
          code: "PUBLISHER_HAS_BOOKS",
          details: { activeBookCount: 0, trashedBookCount: 1 },
          message: "linked",
        },
        409,
      );

    renderDialog();

    await userEvent.click(screen.getByRole("button", { name: deleteDialog.confirm }));

    expect(await screen.findByText(deleteDialog.blockedTitle)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: deleteDialog.openTrash })).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("keeps the dialog open with an inline error for a definite rejection", async () => {
    respondToDelete = () => jsonResponse({ message: "nope" }, 400);

    renderDialog();

    await userEvent.click(screen.getByRole("button", { name: deleteDialog.confirm }));

    expect(await screen.findByText(deleteDialog.genericError)).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("lists both active and trashed books when a publisher has both", () => {
    renderDialog({ booksCount: 2, linkedBookCounts: { activeBookCount: 2, trashedBookCount: 1 } });

    expect(screen.getByText(deleteDialog.activeBooks)).toBeInTheDocument();
    expect(screen.getByText(deleteDialog.trashedBooks)).toBeInTheDocument();
    expect(screen.getAllByRole("definition").map((count) => count.textContent)).toEqual(["2", "1"]);
  });

  it("refreshes the publisher details when the server refuses for linked books", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
    });
    queryClient.setQueryData(publisherKeys.detail("publisher-1"), {});
    respondToDelete = () =>
      jsonResponse(
        {
          code: "PUBLISHER_HAS_BOOKS",
          details: { activeBookCount: 0, trashedBookCount: 1 },
          message: "linked",
        },
        409,
      );
    renderWithProviders(
      <DeletePublisherDialog
        booksCount={0}
        linkedBookCounts={UNUSED}
        onCloseAutoFocus={vi.fn()}
        onOpenChange={vi.fn()}
        open
        publisherId="publisher-1"
        publisherName="Vivat"
      />,
      { queryClient },
    );

    await userEvent.click(screen.getByRole("button", { name: deleteDialog.confirm }));

    await waitFor(() =>
      expect(queryClient.getQueryState(publisherKeys.detail("publisher-1"))?.isInvalidated).toBe(
        true,
      ),
    );
  });

  it("offers only Close when the server refuses without saying which books block it", async () => {
    respondToDelete = () => jsonResponse({ code: "PUBLISHER_HAS_BOOKS", message: "linked" }, 409);

    renderDialog();

    await userEvent.click(screen.getByRole("button", { name: deleteDialog.confirm }));

    const dialog = await screen.findByRole("alertdialog", { name: deleteDialog.blockedTitle });
    expect(within(dialog).getAllByRole("button")).toHaveLength(1);
    expect(within(dialog).getByRole("button", { name: messages.common.close })).toBeEnabled();
    expect(within(dialog).queryByRole("link")).not.toBeInTheDocument();
  });

  it("reports an unknown outcome for a server error", async () => {
    respondToDelete = () => jsonResponse({ message: "boom" }, 500);

    renderDialog();

    await userEvent.click(screen.getByRole("button", { name: deleteDialog.confirm }));

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        messages.common.outcome.unknownTitle,
        expect.objectContaining({ description: messages.common.outcome.unknownDescription }),
      ),
    );
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("only closes when the delete finishes after the user signed out", async () => {
    let releaseDelete: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          releaseDelete = resolve;
        }),
    );
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange });
    await userEvent.click(screen.getByRole("button", { name: deleteDialog.confirm }));
    await screen.findByRole("button", { name: messages.common.pending.deleting });

    clearRecoveryFeedback();
    releaseDelete(new Response(null, { status: 204 }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));

    expect(toast.success).not.toHaveBeenCalled();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(publisherArrival.collection.consumeHeadingFocus()).toBe(false);
  });
});
