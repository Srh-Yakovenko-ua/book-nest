import "@testing-library/jest-dom/vitest";
import type { LoanContactListItemView, LoanListItemView } from "@app/shared";

import { format, subDays } from "date-fns";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  makeBookDetailsView,
  makeBookView,
} from "@/features/books/components/book-details.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { EditLoanDialog } from "./edit-loan-dialog";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const CONTACT_IDS = {
  ihor: "22222222-2222-4222-8222-222222222222",
  marta: "33333333-3333-4333-8333-333333333333",
  olya: "11111111-1111-4111-8111-111111111111",
} as const;

const contactCreate = messages.loans.contactCreate;
const loanCopy = messages.books.details.loan;
const saveName = messages.common.form.save;

const fetchMock = vi.fn();

let searchResults: LoanContactListItemView[] = [];

function contactPicker() {
  return screen.getByLabelText(messages.books.details.loan.lent.personName);
}

function contactsPage(items: LoanContactListItemView[]) {
  return {
    counts: { active: items.length, all: items.length, archived: 0 },
    items,
    page: 1,
    pagesCount: items.length === 0 ? 0 : 1,
    pageSize: 20,
    totalCount: items.length,
  };
}

function contactView(overrides: Partial<LoanContactListItemView> = {}): LoanContactListItemView {
  return {
    activeBorrowedCount: 0,
    activeLentCount: 0,
    archivedAt: null,
    contact: null,
    createdAt: "2026-01-10T10:00:00.000Z",
    id: CONTACT_IDS.ihor,
    loanCount: 1,
    name: "Ігор",
    updatedAt: "2026-01-10T10:00:00.000Z",
    ...overrides,
  };
}

function editCall() {
  return editCalls()[0] as [string, RequestInit] | undefined;
}

function editCalls() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes(`/api/books/${BOOK_ID}/loan`) &&
      (init?.method ?? "GET").toUpperCase() === "PATCH",
  );
}

function editPayload(): unknown {
  return JSON.parse(String(editCall()?.[1].body));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function loanItem(): LoanListItemView {
  return {
    book: {
      cover: null,
      firstAuthorName: "Дж. Р. Р. Толкін",
      id: BOOK_ID,
      originalTitle: null,
      ownershipStatus: "lent_to_someone",
      publisher: null,
      title: "Гобіт",
    },
    contact: null,
    createdAt: "2026-01-05T10:00:00.000Z",
    expectedReturnDate: "2026-02-01",
    id: "loan-1",
    loanContactId: CONTACT_IDS.olya,
    loanDate: "2026-01-05",
    loanUiStatus: "on_time",
    note: null,
    personName: "Оля",
    remindBeforeDays: null,
    remindToReturn: false,
    type: "lent_to_someone",
    updatedAt: "2026-01-05T10:00:00.000Z",
  };
}

async function openNewContact() {
  await userEvent.click(screen.getByRole("button", { name: messages.loans.contactPicker.clear }));
  await userEvent.type(contactPicker(), "Марта");
  await userEvent.click(await screen.findByText("Створити «Марта»"));
  return screen.findByRole("dialog", { name: contactCreate.title });
}

function renderDialog(loan: LoanListItemView = loanItem()) {
  const onOpenChange = vi.fn();
  renderWithProviders(<EditLoanDialog loan={loan} onOpenChange={onOpenChange} open />);
  return { onOpenChange };
}

beforeEach(() => {
  searchResults = [contactView()];
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.endsWith("/api/loans/contacts") && method === "POST") {
      return Promise.resolve(
        jsonResponse(contactView({ id: CONTACT_IDS.marta, loanCount: 0, name: "Марта" }), 201),
      );
    }
    if (url.includes("/api/loans/contacts")) {
      return Promise.resolve(jsonResponse(contactsPage(searchResults)));
    }
    if (url.includes(`/api/books/${BOOK_ID}/loan`) && method === "PATCH") {
      return Promise.resolve(jsonResponse(makeBookView({ id: BOOK_ID })));
    }
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("EditLoanDialog", () => {
  it("offers nothing to save until a value differs from the stored loan", async () => {
    renderDialog();
    const note = screen.getByLabelText(loanCopy.fields.note);

    expect(contactPicker()).toHaveValue("Оля");
    expect(screen.getByRole("button", { name: saveName })).toBeDisabled();
    await userEvent.type(note, "x");
    expect(screen.getByRole("button", { name: saveName })).toBeEnabled();
    await userEvent.type(note, "{Backspace}");
    expect(screen.getByRole("button", { name: saveName })).toBeDisabled();
  });

  it("sends only the field that changed", async () => {
    const { onOpenChange } = renderDialog();

    await userEvent.type(screen.getByLabelText(loanCopy.fields.note), "поверне у травні");
    await userEvent.click(screen.getByRole("button", { name: saveName }));

    await waitFor(() => expect(editCall()).toBeDefined());
    expect(editPayload()).toEqual({ note: "поверне у травні" });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("only reads the loan again while a lost answer stays unconfirmed", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "PATCH") return Promise.reject(new TypeError("Failed to fetch"));
      if (String(input).endsWith(`/api/books/${BOOK_ID}`)) {
        return Promise.resolve(jsonResponse(makeBookDetailsView({ id: BOOK_ID, loanInfo: null })));
      }
      return Promise.reject(new Error(`unexpected ${String(input)}`));
    });
    const { onOpenChange } = renderDialog();
    const note = screen.getByLabelText(loanCopy.fields.note);
    await userEvent.type(note, "x");
    await userEvent.click(screen.getByRole("button", { name: saveName }));
    const check = await screen.findByRole("button", { name: messages.common.outcome.check });

    expect(screen.getByRole("button", { name: saveName })).toBeDisabled();
    await userEvent.click(check);

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: saveName })).toBeDisabled();
    expect(editCalls()).toHaveLength(1);
    expect(note).toHaveValue("x");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("edits a stored note longer than the old form limit", async () => {
    const stored = "а".repeat(400);
    renderDialog({ ...loanItem(), note: stored });

    await userEvent.type(screen.getByLabelText(loanCopy.fields.note), "!");
    await userEvent.click(screen.getByRole("button", { name: saveName }));

    await waitFor(() => expect(editCall()).toBeDefined());
    expect(editPayload()).toEqual({ note: `${stored}!` });
  });

  it("sends one request when the edit is submitted twice", async () => {
    const answered = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) =>
      init?.method === "PATCH" ? new Promise<Response>(() => undefined) : answered?.(input, init),
    );
    renderDialog();
    await userEvent.type(screen.getByLabelText(loanCopy.fields.note), "x");

    await userEvent.dblClick(screen.getByRole("button", { name: saveName }));

    await waitFor(() => expect(editCall()).toBeDefined());
    expect(editCalls()).toHaveLength(1);
  });

  it("offers no field for editing the contact detail of the person", () => {
    renderDialog();

    expect(screen.queryByLabelText("Контакт")).not.toBeInTheDocument();
  });

  it("creates a contact over the edit and keeps the values already typed", async () => {
    searchResults = [];
    renderDialog();
    await userEvent.type(screen.getByLabelText(loanCopy.fields.note), "поверне у травні");
    const child = await openNewContact();

    await userEvent.click(within(child).getByRole("button", { name: contactCreate.submit }));

    await waitFor(() => expect(child).not.toBeInTheDocument());
    expect(editCall()).toBeUndefined();
    expect(contactPicker()).toHaveValue("Марта");
    await userEvent.click(screen.getByRole("button", { name: saveName }));

    await waitFor(() => expect(editCall()).toBeDefined());
    expect(editPayload()).toEqual({
      loanContactId: CONTACT_IDS.marta,
      note: "поверне у травні",
    });
  });

  it("cancels only the new contact and still guards the edited loan", async () => {
    searchResults = [];
    const { onOpenChange } = renderDialog();
    const child = await openNewContact();

    await userEvent.click(within(child).getByRole("button", { name: messages.common.form.cancel }));
    await waitFor(() => expect(child).not.toBeInTheDocument());
    expect(onOpenChange).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));
    const prompt = await screen.findByRole("alertdialog", {
      name: messages.common.discardChanges.title,
    });
    expect(onOpenChange).not.toHaveBeenCalled();
    await userEvent.click(
      within(prompt).getByRole("button", { name: messages.common.discardChanges.confirm }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("moves the loan to the contact picked from the list", async () => {
    renderDialog();

    await userEvent.click(contactPicker());
    await userEvent.click(await screen.findByText("Ігор"));
    await userEvent.click(screen.getByRole("button", { name: saveName }));

    await waitFor(() => expect(editCall()).toBeDefined());
    expect(editPayload()).toEqual({ loanContactId: CONTACT_IDS.ihor });
  });
});

describe("EditLoanDialog return date", () => {
  it("saves a note on an overdue loan that has no loan date", async () => {
    const yesterday = format(subDays(new Date(), 1), "yyyy-MM-dd");
    renderDialog({
      ...loanItem(),
      expectedReturnDate: yesterday,
      loanDate: null,
      loanUiStatus: "overdue",
    });

    await userEvent.type(screen.getByLabelText(loanCopy.fields.note), "remind on Sunday");
    await userEvent.click(screen.getByRole("button", { name: saveName }));

    await waitFor(() => expect(editCall()).toBeDefined());
    expect(editPayload()).toEqual({ note: "remind on Sunday" });
    expect(screen.queryByText(loanCopy.errors.returnBeforeLoan)).not.toBeInTheDocument();
  });

  it("asks for a return date while the reminder is on and drops both once it is off", async () => {
    renderDialog({ ...loanItem(), remindBeforeDays: 1, remindToReturn: true });

    await userEvent.click(
      screen.getByRole("button", { name: `${loanCopy.fields.returnDate}, 1 лютого 2026` }),
    );
    const calendar = await screen.findByRole("grid");
    await userEvent.click(within(calendar).getByRole("button", { name: /\D1-е лютого 2026/ }));
    await userEvent.click(screen.getByRole("button", { name: saveName }));

    expect(await screen.findByText(loanCopy.errors.reminderNeedsDate)).toBeInTheDocument();
    expect(editCall()).toBeUndefined();

    await userEvent.click(screen.getByRole("switch"));
    await waitFor(() =>
      expect(screen.queryByText(loanCopy.errors.reminderNeedsDate)).not.toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole("button", { name: saveName }));

    await waitFor(() => expect(editCall()).toBeDefined());
    expect(editPayload()).toEqual({ expectedReturnDate: null, remindToReturn: false });
  });

  it("refuses a return date earlier than the loan date", async () => {
    renderDialog({ ...loanItem(), expectedReturnDate: "2026-01-04", loanDate: "2026-01-05" });

    await userEvent.type(screen.getByLabelText(loanCopy.fields.note), "x");
    await userEvent.click(screen.getByRole("button", { name: saveName }));

    expect(await screen.findByText(loanCopy.errors.returnBeforeLoan)).toBeInTheDocument();
    expect(editCall()).toBeUndefined();
  });
});
