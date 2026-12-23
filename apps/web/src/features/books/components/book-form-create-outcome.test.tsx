import "@testing-library/jest-dom/vitest";

import type { MediaCrop, UserView } from "@app/shared";
import type { ReactNode } from "react";

import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/features/auth";
import { makeMediaView } from "@/features/lists/model/lists.fixtures";
import messages from "@/messages/uk.json";
import { fireEvent, renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeBookView } from "./book-details.fixtures";
import { CreateBookForm } from "./create-book-form";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ back: vi.fn(), push: routerPush, replace: vi.fn() }),
}));

vi.mock("@/features/media/components/image-crop-dialog", () => ({
  ImageCropDialog: ({
    file,
    onCropped,
  }: {
    file: File;
    onCropped: (result: { crop: MediaCrop; file: File }) => void;
  }) => (
    <button
      onClick={() => onCropped({ crop: { height: 1600, width: 1200, x: 0, y: 0 }, file })}
      type="button"
    >
      complete crop
    </button>
  ),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const TITLE = "Тестова книга";

const discard = messages.common.discardChanges;
const fields = messages.books.fields;
const outcome = messages.common.outcome;
const LISTS_LINK = { href: "/uk/lists", name: "Lists page" } as const;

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

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let createReply: () => Promise<Response>;
let foundTitles: string[];

async function addAuthor() {
  const authorInput = authorField();
  await userEvent.click(authorInput);
  await userEvent.type(authorInput, "Тест Автор");
  await userEvent.click(await screen.findByText("Створити «Тест Автор»"));
}

async function answerRepeat(answer: string) {
  await userEvent.click(await screen.findByRole("button", { name: outcome.repeat }));
  const prompt = await screen.findByRole("alertdialog", { name: outcome.repeatTitle });
  await userEvent.click(within(prompt).getByRole("button", { name: answer }));
}

function authorField(): HTMLElement {
  return screen.getByPlaceholderText("Почніть вводити імʼя автора…");
}

async function checkAgain() {
  const searchesBefore = searchedTitles().length;
  await userEvent.click(await screen.findByRole("button", { name: outcome.check }));
  await waitFor(() => expect(searchedTitles().length).toBeGreaterThan(searchesBefore));
}

function connectionLost(): Promise<Response> {
  return Promise.reject(new TypeError("Failed to fetch"));
}

function creates() {
  return fetchMock.mock.calls.filter(
    ([input, init]) => pathOf(input) === "/api/books" && init?.method === "POST",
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

function leavePrompt() {
  return screen.findByRole("alertdialog", { name: discard.title });
}

function pathOf(input: RequestInfo | URL): string {
  return new URL(String(input), "http://localhost").pathname;
}

async function pickCover() {
  await userEvent.upload(
    screen.getByLabelText("Перетягніть зображення сюди"),
    new File(["image"], "cover.png", { type: "image/png" }),
  );
  await userEvent.click(await screen.findByText("complete crop"));
}

function reply(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const pathname = pathOf(input);
  if (pathname.startsWith("/api/genres") || pathname === "/api/publishers/recent") return json([]);
  if (pathname === "/api/books" && init?.method === "POST") return createReply();
  if (pathname === "/api/media") return json(makeMediaView());
  const items =
    pathname === "/api/books"
      ? foundTitles.map((title, index) => makeBookView({ id: `found-${index}`, title }))
      : [];
  return json({ items, page: 1, pagesCount: 1, pageSize: 20, totalCount: items.length });
}

function searchedTitles(): (null | string)[] {
  return fetchMock.mock.calls
    .filter(([input, init]) => pathOf(input) === "/api/books" && init?.method !== "POST")
    .map(([input]) => new URL(String(input), "http://localhost").searchParams.get("q"));
}

async function submitBook() {
  await userEvent.type(titleField(), TITLE);
  await addAuthor();
  await userEvent.click(submitButton());
}

function submitButton(): HTMLElement {
  return screen.getByRole("button", { name: messages.books.actions.submit });
}

function submitDirectly() {
  const form = titleField().closest("form");
  if (form === null) throw new Error("the title is outside a form");
  fireEvent.submit(form);
}

function titleField(): HTMLElement {
  return screen.getByLabelText(fields.title);
}

function uploads() {
  return fetchMock.mock.calls.filter(([input]) => pathOf(input) === "/api/media");
}

beforeEach(() => {
  sessionStorage.clear();
  useAuthStore.getState().setSession("access-token", READER);
  createReply = connectionLost;
  foundTitles = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(reply);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("createImageBitmap", () => Promise.resolve({ close: vi.fn() }));
});

afterEach(() => {
  act(() => {
    useAuthStore.getState().clearSession();
  });
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CreateBookForm when the answer to a create is lost", () => {
  it("keeps the ordinary submit closed when the search finds nothing", async () => {
    renderWithProviders(<CreateBookForm />);
    await submitBook();

    expect(await screen.findByText(outcome.unresolved)).toBeInTheDocument();
    expect(await screen.findByText(messages.common.filters.noResults)).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    expect(titleField()).toHaveValue(TITLE);
    expect(toast.error).not.toHaveBeenCalled();

    await checkAgain();
    expect(await screen.findByText(messages.common.filters.noResults)).toBeInTheDocument();
    submitDirectly();
    await checkAgain();

    expect(await screen.findByText(messages.common.filters.noResults)).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    expect(titleField()).toHaveValue(TITLE);
    expect(creates()).toHaveLength(1);
  });

  it("keeps the ordinary submit closed when the search finds a book with the title", async () => {
    foundTitles = [TITLE];
    renderWithProviders(<CreateBookForm />);
    await submitBook();

    expect(await screen.findByRole("link", { name: TITLE })).toHaveAttribute(
      "href",
      "/books/found-0",
    );
    expect(searchedTitles()).toContain(TITLE);
    expect(submitButton()).toBeDisabled();

    await checkAgain();
    expect(await screen.findByRole("link", { name: TITLE })).toBeInTheDocument();
    submitDirectly();
    await checkAgain();

    expect(await screen.findByRole("link", { name: TITLE })).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    expect(titleField()).toHaveValue(TITLE);
    expect(creates()).toHaveLength(1);
  });

  it("sends nothing when the reader backs out of creating the book again", async () => {
    renderWithProviders(<CreateBookForm />);
    await submitBook();

    await answerRepeat(messages.common.confirmation.cancel);

    await waitFor(() => expect(screen.getByRole("button", { name: outcome.repeat })).toHaveFocus());
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    expect(creates()).toHaveLength(1);
  });

  it("sends the book once more after the reader confirms the repeat", async () => {
    renderWithProviders(<CreateBookForm />);
    await submitBook();
    await screen.findByText(outcome.unresolved);
    createReply = () => json(makeBookView({ id: "book-created", title: TITLE }));

    await answerRepeat(outcome.repeatConfirm);

    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/books/book-created"));
    expect(creates()).toHaveLength(2);
  });

  it("closes the submit again when the answer to a confirmed repeat is lost too", async () => {
    renderWithProviders(<CreateBookForm />);
    await submitBook();

    await answerRepeat(outcome.repeatConfirm);
    await waitFor(() => expect(creates()).toHaveLength(2));

    expect(await screen.findByRole("button", { name: outcome.repeat })).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    submitDirectly();
    await checkAgain();
    expect(creates()).toHaveLength(2);
  });

  it("stays unresolved when a confirmed repeat stops at an invalid field", async () => {
    renderWithProviders(<CreateBookForm />);
    await submitBook();
    await screen.findByRole("button", { name: outcome.repeat });
    await userEvent.clear(titleField());

    await answerRepeat(outcome.repeatConfirm);

    await waitFor(() => expect(titleField()).toBeInvalid());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    await waitFor(() => expect(titleField()).toHaveFocus());
    expect(screen.getByText(outcome.unresolved)).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    expect(creates()).toHaveLength(1);
  });

  it("uploads the cover only once across a confirmed repeat", async () => {
    renderWithProviders(<CreateBookForm />);
    await pickCover();
    await submitBook();
    await screen.findByText(outcome.unresolved);
    createReply = () => json(makeBookView({ id: "book-created", title: TITLE }));

    await answerRepeat(outcome.repeatConfirm);

    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/books/book-created"));
    expect(creates()).toHaveLength(2);
    expect(uploads()).toHaveLength(1);
    const [first, second] = creates().map(([, init]) => String(init?.body));
    expect(first).toContain(makeMediaView().id);
    expect(second).toBe(first);
  });

  it("shows a refusal at the top of the form and lets the reader send the book again", async () => {
    createReply = () => json({ message: "Bad request" }, 400);
    renderWithProviders(<CreateBookForm />);
    await submitBook();

    expect(await screen.findByText(messages.books.submit.error)).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.queryByText(outcome.unresolved)).not.toBeInTheDocument();
    await waitFor(() => expect(submitButton()).toBeEnabled());

    createReply = () => json(makeBookView({ id: "book-created", title: TITLE }));
    await userEvent.click(submitButton());

    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/books/book-created"));
    expect(creates()).toHaveLength(2);
  });
});

describe("CreateBookForm with a cover to upload first", () => {
  it("creates the book with the uploaded cover", async () => {
    createReply = () => json(makeBookView({ id: "book-created", title: TITLE }));
    renderWithProviders(<CreateBookForm />);
    await pickCover();
    await submitBook();

    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/books/book-created"));
    expect(creates()).toHaveLength(1);
    expect(toast.success).toHaveBeenCalledOnce();
  });

  it("creates nothing and stays silent when the session ends after the upload", async () => {
    createReply = () => json(makeBookView({ id: "book-created", title: TITLE }));
    const { queryClient } = renderWithProviders(<CreateBookForm />);
    await pickCover();
    let isUploaded = false;
    queryClient.getMutationCache().subscribe((event) => {
      if (isUploaded || event.type !== "updated" || event.action.type !== "success") return;
      isUploaded = true;
      useAuthStore.getState().clearSession();
    });
    await submitBook();

    await waitFor(() => expect(isUploaded).toBe(true));
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(creates()).toHaveLength(0);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(routerPush).not.toHaveBeenCalled();
  });
});

describe("CreateBookForm errors", () => {
  it("names the missing author in the page language and moves the focus there", async () => {
    renderWithProviders(<CreateBookForm />);
    await userEvent.type(titleField(), TITLE);

    await userEvent.click(submitButton());

    expect(await screen.findByText(fields.authorsRequired)).toBeInTheDocument();
    await waitFor(() => expect(authorField()).toHaveFocus());
    expect(creates()).toHaveLength(0);
  });

  it("puts a server error without a field of its own at the top of the form", async () => {
    createReply = () =>
      json({ errorsMessages: [{ field: "mystery", message: "Unexpected value" }] }, 400);
    renderWithProviders(<CreateBookForm />);

    await submitBook();

    expect(await screen.findByText(messages.books.submit.error)).toBeInTheDocument();
    expect(screen.queryByText("Unexpected value")).not.toBeInTheDocument();
    expect(titleField()).toHaveValue(TITLE);
  });

  it("opens the closed section that holds a rejected field and focuses the field", async () => {
    createReply = () => json({ errorsMessages: [{ field: "isbn", message: "Invalid ISBN" }] }, 400);
    renderWithProviders(<CreateBookForm />);

    await submitBook();

    expect(await screen.findByText(messages.common.form.errors.invalidValue)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByLabelText(messages.books.editionDetails.fields.isbn, { exact: false }),
      ).toHaveFocus(),
    );
    expect(screen.queryByText("Invalid ISBN")).not.toBeInTheDocument();
    expect(screen.queryByText(messages.books.submit.error)).not.toBeInTheDocument();
  });

  it("keeps the picked cover for another try when its upload fails", async () => {
    let isUploadBroken = true;
    fetchMock.mockImplementation((input, init) =>
      pathOf(input) === "/api/media" && isUploadBroken ? connectionLost() : reply(input, init),
    );
    createReply = () => json(makeBookView({ id: "book-created", title: TITLE }));
    renderWithProviders(<CreateBookForm />);
    await pickCover();
    await submitBook();

    expect(await screen.findByText(messages.common.form.media.network)).toBeInTheDocument();
    expect(creates()).toHaveLength(0);

    isUploadBroken = false;
    await waitFor(() => expect(submitButton()).toBeEnabled());
    await userEvent.click(submitButton());

    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/books/book-created"));
  });
});

describe("CreateBookForm while leaving the page", () => {
  function renderBesideLink() {
    renderWithProviders(
      <>
        <CreateBookForm />
        <a href={LISTS_LINK.href}>{LISTS_LINK.name}</a>
      </>,
    );
  }

  beforeEach(() => {
    window.history.replaceState(null, "", "/uk/books/new");
  });

  it("leaves without a question once the typed text is taken back", async () => {
    renderWithProviders(<CreateBookForm />);
    await userEvent.type(titleField(), TITLE);
    await userEvent.clear(titleField());

    await userEvent.click(screen.getByRole("button", { name: messages.books.actions.cancel }));

    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/books"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks on the browser Back and keeps the draft when the reader stays", async () => {
    renderWithProviders(<CreateBookForm />);
    await userEvent.type(titleField(), TITLE);

    act(() => window.history.back());

    const prompt = await leavePrompt();
    expect(prompt).toHaveAccessibleDescription(discard.leavePage);
    await userEvent.click(within(prompt).getByRole("button", { name: discard.cancel }));

    expect(titleField()).toHaveValue(TITLE);
    expect(routerPush).not.toHaveBeenCalled();
  });

  it("asks on an in-app link and follows it after the discard", async () => {
    renderBesideLink();
    await userEvent.type(titleField(), TITLE);

    await userEvent.click(screen.getByRole("link", { name: LISTS_LINK.name }));
    expect(routerPush).not.toHaveBeenCalled();
    await userEvent.click(
      within(await leavePrompt()).getByRole("button", { name: discard.confirm }),
    );

    await waitFor(() =>
      expect(routerPush).toHaveBeenCalledExactlyOnceWith("/lists", { locale: "uk" }),
    );
  });

  it("holds every way out without a question while the book is being saved", async () => {
    createReply = () => new Promise<Response>(() => undefined);
    renderBesideLink();
    await submitBook();
    await waitFor(() => expect(creates()).toHaveLength(1));

    await userEvent.click(screen.getByRole("link", { name: LISTS_LINK.name }));

    expect(titleField()).toBeDisabled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(routerPush).not.toHaveBeenCalled();
  });

  it("sends one request for two submits in the same moment", async () => {
    createReply = () => json(makeBookView({ id: "book-created", title: TITLE }));
    renderWithProviders(<CreateBookForm />);
    await userEvent.type(titleField(), TITLE);
    await addAuthor();

    submitDirectly();
    submitDirectly();

    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/books/book-created"));
    expect(creates()).toHaveLength(1);
  });
});
