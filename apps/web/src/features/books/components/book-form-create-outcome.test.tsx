import "@testing-library/jest-dom/vitest";

import type { UserView } from "@app/shared";
import type { ReactNode } from "react";

import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/features/auth";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeBookView } from "./book-details.fixtures";
import { CreateBookForm } from "./create-book-form";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ back: vi.fn(), push: routerPush, replace: vi.fn() }),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const TITLE = "Тестова книга";

const outcome = messages.common.outcome;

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

function pathOf(input: RequestInfo | URL): string {
  return new URL(String(input), "http://localhost").pathname;
}

function reply(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const pathname = pathOf(input);
  if (pathname.startsWith("/api/genres") || pathname === "/api/publishers/recent") return json([]);
  if (pathname === "/api/books" && init?.method === "POST") return createReply();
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
  await userEvent.type(screen.getByLabelText(messages.books.fields.title), TITLE);
  const authorInput = screen.getByPlaceholderText("Почніть вводити імʼя автора…");
  await userEvent.click(authorInput);
  await userEvent.type(authorInput, "Тест Автор");
  await userEvent.click(await screen.findByText("Створити «Тест Автор»"));
  await userEvent.click(submitButton());
}

function submitButton(): HTMLElement {
  return screen.getByRole("button", { name: messages.books.actions.submit });
}

beforeEach(() => {
  sessionStorage.clear();
  useAuthStore.getState().setSession("access-token", READER);
  createReply = connectionLost;
  foundTitles = [];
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

describe("CreateBookForm when the answer to a create is lost", () => {
  it("holds back a repeat until the library was searched for the title", async () => {
    renderWithProviders(<CreateBookForm />);
    await submitBook();

    expect(await screen.findByText(outcome.unresolved)).toBeInTheDocument();
    expect(await screen.findByText(messages.common.filters.noResults)).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    expect(screen.getByLabelText(messages.books.fields.title)).toHaveValue(TITLE);
    expect(toast.error).not.toHaveBeenCalled();

    foundTitles = [TITLE];
    await userEvent.click(screen.getByRole("button", { name: outcome.check }));

    expect(await screen.findByRole("link", { name: TITLE })).toHaveAttribute(
      "href",
      "/books/found-0",
    );
    expect(searchedTitles()).toContain(TITLE);
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(creates()).toHaveLength(1);
  });

  it("says that nothing was found and lets the reader send the book again", async () => {
    renderWithProviders(<CreateBookForm />);
    await submitBook();
    await userEvent.click(await screen.findByRole("button", { name: outcome.check }));
    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(screen.getByText(messages.common.filters.noResults)).toBeInTheDocument();

    createReply = () => json(makeBookView({ id: "book-created", title: TITLE }));
    await userEvent.click(submitButton());

    await waitFor(() => expect(routerPush).toHaveBeenCalledWith("/books/book-created"));
    expect(creates()).toHaveLength(2);
  });

  it("keeps the ordinary error and an open submit for a refusal", async () => {
    createReply = () => json({ message: "Bad request" }, 400);
    renderWithProviders(<CreateBookForm />);
    await submitBook();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(messages.books.submit.error));
    expect(screen.queryByText(outcome.unresolved)).not.toBeInTheDocument();
    expect(submitButton()).toBeEnabled();
  });
});
