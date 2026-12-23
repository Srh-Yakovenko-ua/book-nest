import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { QUOTE_CREATE_ERROR_CODES } from "@app/shared";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { BookSelectOption } from "@/features/books/model/book-select-option";

import { makeBookView } from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { fireEvent, renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeQuote } from "../model/quotes.fixtures";
import { QuoteDialog } from "./quote-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

type Reply = () => Promise<Response>;

const OUTCOME = {
  checking: "Не вдалося підтвердити результат. Перевіряємо зміни…",
  recheck: "Перевірити результат",
  retry: "Спробувати ще раз",
  unavailable: "Цей запис більше недоступний.",
  unresolved: "Результат ще не підтверджено. Перевірте зміни, перш ніж повторювати дію.",
} as const;

const TEXT = "Страх — убивця розуму.";

const QUOTE = makeQuote({ text: TEXT });

const BOOK: BookSelectOption = {
  authorName: QUOTE.book.firstAuthorName,
  cover: null,
  id: QUOTE.bookId,
  title: QUOTE.book.title,
};

const PostedQuoteSchema = z.object({
  createIntent: z.object({ id: z.uuid(), issuedAt: z.iso.datetime() }),
  text: z.string(),
});

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let postReplies: Reply[];
let statusReplies: Reply[];

function connectionLost(): Promise<Response> {
  return Promise.reject(new TypeError("Failed to fetch"));
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function posts() {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "POST")
    .map(([, init]) => PostedQuoteSchema.parse(JSON.parse(String(init?.body))));
}

function renderCreate(onOpenChange = vi.fn()) {
  return {
    ...renderWithProviders(
      <QuoteDialog book={BOOK} mode="create" onOpenChange={onOpenChange} open />,
    ),
    onOpenChange,
  };
}

function statusReads(): string[] {
  return fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.includes("/quotes/create-intents/"));
}

function submitButton(): HTMLElement {
  return screen.getByRole("button", { name: messages.quotes.dialog.addSubmit });
}

async function submitQuote() {
  await userEvent.type(textField(), TEXT);
  await userEvent.click(submitButton());
}

function textField(): HTMLElement {
  return screen.getByLabelText(/Текст цитати/);
}

beforeEach(() => {
  postReplies = [];
  statusReplies = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = String(input);
    if (init?.method === "POST") return (postReplies.shift() ?? connectionLost)();
    if (url.includes("/quotes/create-intents/")) return (statusReplies.shift() ?? connectionLost)();
    if (url.endsWith("/chapters")) return json({ chapters: [] });
    return json({ ...makeBookView({ id: BOOK.id }), notesCount: 0, quotesCount: 0 });
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("QuoteDialog when the answer to a create is lost", () => {
  it("finishes as an ordinary save once the server confirms the same submission", async () => {
    postReplies = [connectionLost];
    statusReplies = [() => json({ quote: QUOTE, status: "committed" })];
    const { onOpenChange } = renderCreate();

    await submitQuote();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(posts()).toHaveLength(1);
    expect(statusReads()).toEqual([
      `/api/books/${BOOK.id}/quotes/create-intents/${posts()[0]?.createIntent.id}`,
    ]);
  });

  it("repeats the unchanged quote with the same id, time and text", async () => {
    postReplies = [connectionLost, () => json(QUOTE)];
    statusReplies = [() => json({ status: "unknown" })];
    const { onOpenChange } = renderCreate();

    await submitQuote();
    expect(await screen.findByText(OUTCOME.unresolved)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: OUTCOME.retry }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(posts()).toHaveLength(2);
    expect(posts()[1]).toEqual(posts()[0]);
  });

  it("keeps the text typed after the save when a later check finds the first quote", async () => {
    postReplies = [connectionLost];
    statusReplies = [
      () => json({ status: "unknown" }),
      () => json({ quote: QUOTE, status: "committed" }),
    ];
    const { onOpenChange } = renderCreate();

    await submitQuote();
    await screen.findByText(OUTCOME.unresolved);
    await userEvent.type(textField(), " Далі.");
    await userEvent.click(screen.getByRole("button", { name: OUTCOME.recheck }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(textField()).toHaveValue(`${TEXT} Далі.`);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(posts()).toHaveLength(1);
  });

  it("sends an edited quote as a new submission", async () => {
    postReplies = [connectionLost, () => json(QUOTE)];
    statusReplies = [() => json({ status: "unknown" })];
    renderCreate();

    await submitQuote();
    await screen.findByText(OUTCOME.unresolved);
    await userEvent.type(textField(), " Далі.");
    await userEvent.click(submitButton());

    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts()[1]?.text).toBe(`${TEXT} Далі.`);
    expect(posts()[1]?.createIntent.id).not.toBe(posts()[0]?.createIntent.id);
  });

  it.each([
    { reply: () => json({ status: "expired" }), text: OUTCOME.unresolved, title: "expired" },
    { reply: () => json({ status: "unavailable" }), text: OUTCOME.unavailable, title: "retired" },
    {
      reply: () => json({ message: "Not found" }, 404),
      text: OUTCOME.unresolved,
      title: "unknown to an older server",
    },
  ])("never repeats a submission that is $title", async ({ reply, text }) => {
    postReplies = [connectionLost];
    statusReplies = [reply];
    renderCreate();

    await submitQuote();

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
    expect(screen.queryByRole("button", { name: OUTCOME.retry })).not.toBeInTheDocument();
    expect(textField()).toHaveValue(TEXT);
    expect(posts()).toHaveLength(1);
  });

  it("reads the result again on request without another post", async () => {
    postReplies = [connectionLost];
    statusReplies = [
      () => json({ status: "unknown" }),
      () => json({ quote: QUOTE, status: "committed" }),
    ];
    const { onOpenChange } = renderCreate();

    await submitQuote();
    await userEvent.click(await screen.findByRole("button", { name: OUTCOME.recheck }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(posts()).toHaveLength(1);
    expect(statusReads()).toHaveLength(2);
  });

  it("reports the unresolved result after the reader left the page", async () => {
    let answerStatus: (response: Promise<Response>) => void = () => undefined;
    postReplies = [connectionLost];
    statusReplies = [
      () =>
        new Promise((resolve) => {
          answerStatus = resolve;
        }),
    ];
    const { unmount } = renderCreate();

    await submitQuote();
    expect(await screen.findByText(OUTCOME.checking)).toBeInTheDocument();
    unmount();
    answerStatus(json({ status: "unknown" }));

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        messages.common.outcome.unknownTitle,
        expect.objectContaining({ description: OUTCOME.unresolved }),
      ),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe("QuoteDialog when the answer to an edit is lost", () => {
  it("sends no second save and only reads the quotes on a check", async () => {
    const serve = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input, init) =>
      init?.method === "PATCH" || serve === undefined ? connectionLost() : serve(input, init),
    );
    const sent = (method: "GET" | "PATCH", path: RegExp) =>
      fetchMock.mock.calls.filter(
        ([input, init]) => (init?.method ?? "GET") === method && path.test(String(input)),
      );
    renderWithProviders(
      <QuoteDialog book={BOOK} mode="edit" onOpenChange={vi.fn()} open quote={QUOTE} />,
    );
    await userEvent.type(textField(), " Продовження.");
    const save = screen.getByRole("button", { name: messages.common.form.save });
    await userEvent.click(save);
    const check = await screen.findByRole("button", { name: OUTCOME.recheck });

    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Сторінка/), "{Enter}");
    await userEvent.click(check);

    await waitFor(() => expect(sent("GET", /\/api\/quotes\?/)).toHaveLength(2));
    expect(await screen.findByText(OUTCOME.unresolved)).toBeInTheDocument();
    expect(textField()).toHaveValue(`${TEXT} Продовження.`);
    expect(save).toBeDisabled();
    expect(sent("PATCH", /\/quotes\//)).toHaveLength(1);
  });
});

describe("QuoteDialog on a device with a wrong clock", () => {
  const SERVER_TIME = "2026-04-01T08:00:00.000Z";

  function refusedAsExpired(): Promise<Response> {
    return json(
      {
        code: QUOTE_CREATE_ERROR_CODES.intentExpired,
        details: { serverTime: SERVER_TIME },
        message: "The quote submission is too old or its time is wrong",
      },
      409,
    );
  }

  it("saves the quote with the server time after the first refusal", async () => {
    postReplies = [refusedAsExpired, () => json(QUOTE, 201)];
    const { onOpenChange } = renderCreate();

    await submitQuote();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    const [refused, saved] = posts();
    expect(posts()).toHaveLength(2);
    expect(saved).toMatchObject({ createIntent: { issuedAt: SERVER_TIME }, text: TEXT });
    expect(saved?.createIntent.id).not.toBe(refused?.createIntent.id);
  });

  it("stops after the corrected time is refused too and keeps the text", async () => {
    postReplies = [refusedAsExpired, refusedAsExpired];
    renderCreate();

    await submitQuote();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      messages.quotes.dialog.errors.generic,
    );
    expect(posts()).toHaveLength(2);
    expect(textField()).toHaveValue(TEXT);
  });
});

describe("QuoteDialog while a create is on its way", () => {
  it("sends one request when submit fires twice before the first one leaves", async () => {
    postReplies = [() => json(QUOTE), () => json(QUOTE)];
    const { onOpenChange } = renderCreate();
    await userEvent.type(textField(), TEXT);
    const submit = submitButton();

    fireEvent.click(submit);
    fireEvent.click(submit);

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(posts()).toHaveLength(1);
  });

  it("ignores Escape, the close button and a second submit", async () => {
    postReplies = [() => new Promise(() => undefined)];
    const { onOpenChange } = renderCreate();

    await submitQuote();
    await waitFor(() => expect(submitButton()).toHaveAttribute("aria-busy", "true"));
    await userEvent.keyboard("{Escape}");
    await userEvent.type(textField(), "{Control>}{Enter}{/Control}");

    expect(screen.getByRole("button", { name: "Скасувати" })).toBeDisabled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(posts()).toHaveLength(1);
  });

  it("keeps the text after a refusal and gives the corrected submit a new id", async () => {
    postReplies = [() => json({ message: "Bad request" }, 400), () => json(QUOTE)];
    const { onOpenChange } = renderCreate();

    await submitQuote();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      messages.quotes.dialog.errors.generic,
    );
    expect(textField()).toHaveValue(TEXT);
    expect(statusReads()).toEqual([]);
    await userEvent.click(submitButton());

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(posts()[1]?.createIntent.id).not.toBe(posts()[0]?.createIntent.id);
  });

  it("names a quote the server already retired as unavailable", async () => {
    postReplies = [
      () => json({ code: QUOTE_CREATE_ERROR_CODES.intentUnavailable, message: "Unavailable" }, 409),
    ];
    renderCreate();

    await submitQuote();

    expect(await screen.findByText(OUTCOME.unavailable)).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
  });
});
