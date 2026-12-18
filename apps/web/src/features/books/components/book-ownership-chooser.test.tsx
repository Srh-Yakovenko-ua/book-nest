import type { BookDetailsView } from "@app/shared";
import type { ReactNode } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

import messages from "@/messages/uk.json";
import {
  createTestQueryClient,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { bookKeys } from "../api/book-keys";
import { makeBookDetailsView, makeBookView } from "./book-details.fixtures";
import { BookOwnershipChooser } from "./book-ownership-chooser";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOOK_TITLE = "Останнє бажання";
const MARK_OWNED_PATH = `/api/books/${BOOK_ID}/ownership/mark-owned`;

const ownershipActions = messages.books.ownershipActions;
const commands = ownershipActions.commands;
const chooserText = ownershipActions.chooser;
const statusLabels = messages.books.ownershipStatus.options;

const fetchMock = vi.fn();
const onClose = vi.fn();
const onSuccess = vi.fn();

let serverBook: BookDetailsView;
let respondToBook: () => Promise<Response>;
let respondToMarkOwned: () => Promise<Response>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

async function openChooser(book: BookDetailsView): Promise<HTMLElement> {
  serverBook = book;
  renderWithProviders(
    <BookOwnershipChooser
      onClose={onClose}
      onSuccess={onSuccess}
      target={{ bookId: BOOK_ID, kind: "single", origin: { kind: "details" }, title: BOOK_TITLE }}
    />,
  );
  const status = statusLabels[book.ownershipStatus];
  await screen.findByText(chooserText.current.replace("{status}", status));
  return screen.getByRole("dialog", { name: chooserText.title });
}

function writeRequests(): string[] {
  return fetchMock.mock.calls
    .filter(([, init]) => String(init?.method ?? "GET").toUpperCase() !== "GET")
    .map(([input]) => new URL(String(input), "http://localhost").pathname);
}

beforeEach(() => {
  serverBook = makeBookDetailsView();
  respondToBook = () => Promise.resolve(jsonResponse(serverBook));
  respondToMarkOwned = () =>
    Promise.resolve(jsonResponse(makeBookView({ ownershipStatus: "owned" })));
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.pathname === "/api/profile/settings")
      return Promise.resolve(jsonResponse(defaultUserProfileSettings));
    if (url.pathname === `/api/books/${BOOK_ID}` && method === "GET") return respondToBook();
    if (url.pathname === MARK_OWNED_PATH && method === "POST") return respondToMarkOwned();
    return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("BookOwnershipChooser", () => {
  it("offers the wishlist commands and no status that only a loan or a delivery can set", async () => {
    const dialog = await openChooser(
      makeBookDetailsView({ loanInfo: null, ownershipStatus: "want_to_buy", purchaseInfo: null }),
    );

    for (const name of [
      commands.markBought,
      commands.markOwned,
      commands.startDelivery,
      commands.loanBorrowed,
      commands.removeFromWishlist,
    ]) {
      expect(within(dialog).getByRole("button", { name })).toBeEnabled();
    }
    expect(
      within(dialog).queryByRole("button", { name: commands.wantToBuy }),
    ).not.toBeInTheDocument();
    for (const status of ["in_transit", "borrowed_from_someone", "lent_to_someone"] as const) {
      expect(
        within(dialog).queryByRole("button", { name: statusLabels[status] }),
      ).not.toBeInTheDocument();
    }
    expect(within(dialog).queryByRole("radio")).not.toBeInTheDocument();
  });

  it("marks the book owned with one request and holds every command while it is saving", async () => {
    let answerMarkOwned: (response: Response) => void = () => undefined;
    respondToMarkOwned = () =>
      new Promise<Response>((resolve) => {
        answerMarkOwned = resolve;
      });
    const dialog = await openChooser(
      makeBookDetailsView({ ownershipStatus: "none", purchaseInfo: null }),
    );

    await userEvent.click(within(dialog).getByRole("button", { name: commands.markOwned }));

    expect(
      await within(dialog).findByRole("button", { name: ownershipActions.saving }),
    ).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: commands.wantToBuy })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: chooserText.cancel })).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();

    answerMarkOwned(jsonResponse(makeBookView({ ownershipStatus: "owned" })));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith(messages.books.details.ownership.toast.updated);
    expect(writeRequests()).toEqual([MARK_OWNED_PATH]);
  });

  it("opens the wishlist form instead of changing the status at once", async () => {
    const dialog = await openChooser(
      makeBookDetailsView({ ownershipStatus: "none", purchaseInfo: null }),
    );

    await userEvent.click(within(dialog).getByRole("button", { name: commands.wantToBuy }));

    expect(
      await screen.findByRole("heading", {
        name: messages.books.details.ownership.buyDialog.title,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: chooserText.title })).not.toBeInTheDocument();
    expect(writeRequests()).toEqual([]);
  });

  it("asks to confirm before removing an owned copy", async () => {
    const dialog = await openChooser(
      makeBookDetailsView({ loanInfo: null, ownershipStatus: "owned" }),
    );

    expect(within(dialog).getByRole("button", { name: commands.loanLent })).toBeEnabled();
    await userEvent.click(within(dialog).getByRole("button", { name: commands.removeOwned }));

    expect(
      await screen.findByRole("alertdialog", {
        name: ownershipActions.removeOwned.title.replace("{title}", BOOK_TITLE),
      }),
    ).toBeInTheDocument();
    expect(writeRequests()).toEqual([]);
  });

  it("waits for the status the server returns before offering commands for a stale cached one", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      bookKeys.detail(BOOK_ID),
      makeBookDetailsView({ ownershipStatus: "none" }),
    );
    let answerBook: (response: Response) => void = () => undefined;
    respondToBook = () =>
      new Promise<Response>((resolve) => {
        answerBook = resolve;
      });
    renderWithProviders(
      <BookOwnershipChooser
        onClose={onClose}
        onSuccess={onSuccess}
        target={{ bookId: BOOK_ID, kind: "single", origin: { kind: "details" }, title: BOOK_TITLE }}
      />,
      { queryClient },
    );

    expect(await screen.findByText(chooserText.checking)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: commands.wantToBuy })).not.toBeInTheDocument();

    answerBook(jsonResponse(makeBookDetailsView({ loanInfo: null, ownershipStatus: "owned" })));

    expect(
      await screen.findByText(chooserText.current.replace("{status}", statusLabels.owned)),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: commands.removeOwned })).toBeEnabled();
    expect(screen.queryByRole("button", { name: commands.wantToBuy })).not.toBeInTheDocument();
  });
});

describe("BookOwnershipChooser focus once the commands load", () => {
  function holdBookResponse() {
    let answerBook: (response: Response) => void = () => undefined;
    respondToBook = () =>
      new Promise<Response>((resolve) => {
        answerBook = resolve;
      });
    return (book: BookDetailsView) => answerBook(jsonResponse(book));
  }

  function openWithoutCommands() {
    return renderWithProviders(
      <BookOwnershipChooser
        onClose={onClose}
        onSuccess={onSuccess}
        target={{ bookId: BOOK_ID, kind: "single", origin: { kind: "details" }, title: BOOK_TITLE }}
      />,
    );
  }

  const wishlistBook = makeBookDetailsView({
    loanInfo: null,
    ownershipStatus: "want_to_buy",
    purchaseInfo: null,
  });

  it("moves focus from the title to the first command", async () => {
    const answerBook = holdBookResponse();
    openWithoutCommands();

    await screen.findByText(chooserText.checking);
    expect(screen.getByRole("heading", { name: chooserText.title })).toHaveFocus();

    answerBook(wishlistBook);

    expect(await screen.findByRole("button", { name: commands.markBought })).toHaveFocus();
  });

  it("leaves focus where the user moved it before the commands loaded", async () => {
    const answerBook = holdBookResponse();
    openWithoutCommands();

    await screen.findByText(chooserText.checking);
    await userEvent.tab();
    const cancel = screen.getByRole("button", { name: chooserText.cancel });
    expect(cancel).toHaveFocus();

    answerBook(wishlistBook);

    expect(await screen.findByRole("button", { name: commands.markBought })).not.toHaveFocus();
    expect(cancel).toHaveFocus();
  });
});
