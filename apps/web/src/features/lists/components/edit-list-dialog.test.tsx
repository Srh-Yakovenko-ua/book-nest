import "@testing-library/jest-dom/vitest";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeCustomListCard, makeCustomListDetail } from "../model/lists.fixtures";
import { EditListDialog } from "./edit-list-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const fetchMock = vi.fn();

const SAVE = "Зберегти зміни";

let respondToRead: () => Promise<Response>;
let respondToUpdate: () => Promise<Response>;

function callsOf(method: string) {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes("/api/lists") && (init?.method ?? "GET").toUpperCase() === method,
  ) as [string, RequestInit][];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function lostAnswer(): Promise<Response> {
  return Promise.reject(new TypeError("Failed to fetch"));
}

function nameField() {
  return screen.findByLabelText("Назва списку");
}

function renderDialog(onOpenChange = vi.fn()) {
  return renderWithProviders(
    <EditListDialog list={{ id: "list-9" }} onOpenChange={onOpenChange} open />,
  );
}

function saveButton() {
  return screen.getByRole("button", { name: SAVE });
}

function savedList(overrides: Parameters<typeof makeCustomListDetail>[0] = {}) {
  return makeCustomListDetail({
    description: "Затишні книги",
    id: "list-9",
    name: "Осіннє читання",
    ...overrides,
  });
}

function sentPatch(): unknown {
  return JSON.parse(String(callsOf("PATCH")[0]?.[1].body));
}

function serveList(overrides: Parameters<typeof makeCustomListDetail>[0] = {}) {
  respondToRead = () => Promise.resolve(jsonResponse(savedList(overrides)));
}

beforeEach(() => {
  serveList();
  respondToUpdate = () => Promise.resolve(jsonResponse(makeCustomListCard()));
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/lists") && method === "PATCH") return respondToUpdate();
    if (url.includes("/api/lists/list-9") && method === "GET") return respondToRead();
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("EditListDialog", () => {
  it("keeps the save action disabled until something changes", async () => {
    renderDialog();
    const name = await nameField();

    expect(saveButton()).toBeDisabled();
    await userEvent.type(name, "   ");
    expect(saveButton()).toBeDisabled();
    await userEvent.type(name, "оновлене");
    expect(saveButton()).toBeEnabled();
  });

  it("submits the edited values and confirms with a toast", async () => {
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.clear(await nameField());
    await userEvent.type(await nameField(), "Зимове читання");
    await userEvent.click(saveButton());

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(String(callsOf("PATCH")[0]?.[0])).toContain("/api/lists/list-9");
    expect(sentPatch()).toEqual({ name: "Зимове читання" });
    expect(toast.success).toHaveBeenCalledWith("Список оновлено");
  });

  it("sends an emptied description as null so the server clears it", async () => {
    renderDialog();
    await nameField();

    await userEvent.clear(screen.getByRole("textbox", { name: "Опис" }));
    await userEvent.click(saveButton());

    await waitFor(() => expect(callsOf("PATCH")).toHaveLength(1));
    expect(sentPatch()).toEqual({ description: null });
  });

  it("surfaces a duplicate name and lets the corrected name be sent", async () => {
    respondToUpdate = () => Promise.resolve(jsonResponse({ message: "duplicate" }, 409));
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.type(await nameField(), " дублікат");
    await userEvent.click(saveButton());

    expect(await screen.findByText("Список із такою назвою вже існує")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();

    respondToUpdate = () => Promise.resolve(jsonResponse(makeCustomListCard()));
    await userEvent.type(await nameField(), " два");
    await userEvent.click(saveButton());

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(callsOf("PATCH")).toHaveLength(2);
  });
});

describe("EditListDialog opening on the saved list", () => {
  it("shows no fields until the list is read, then fills them from the answer", async () => {
    let answer: (response: Response) => void = () => undefined;
    respondToRead = () => new Promise((resolve) => (answer = resolve));
    renderDialog();

    expect(screen.queryByLabelText("Назва списку")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: SAVE })).not.toBeInTheDocument();
    await waitFor(() => expect(callsOf("GET")).toHaveLength(1));
    answer(jsonResponse(savedList({ name: "Назва з іншої вкладки" })));

    expect(await nameField()).toHaveValue("Назва з іншої вкладки");
  });

  it("offers a retry when the list cannot be read", async () => {
    respondToRead = () => Promise.resolve(jsonResponse({ message: "down" }, 500));
    renderDialog();

    expect(await screen.findByText(messages.common.form.errors.load)).toBeInTheDocument();
    expect(screen.queryByLabelText("Назва списку")).not.toBeInTheDocument();

    serveList();
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    expect(await nameField()).toHaveValue("Осіннє читання");
  });

  it("reads the list again on every open", async () => {
    const view = renderDialog();
    expect(await nameField()).toHaveValue("Осіннє читання");
    view.rerender(<EditListDialog list={{ id: "list-9" }} onOpenChange={vi.fn()} open={false} />);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    serveList({ name: "Нова назва" });
    view.rerender(<EditListDialog list={{ id: "list-9" }} onOpenChange={vi.fn()} open />);

    expect(await nameField()).toHaveValue("Нова назва");
  });

  it("keeps the draft when the list is refetched", async () => {
    const { queryClient } = renderDialog();
    await userEvent.type(await nameField(), " удвох");

    serveList({ name: "Назва з іншої вкладки" });
    await act(() => queryClient.invalidateQueries());

    expect(await nameField()).toHaveValue("Осіннє читання удвох");
  });
});

describe("EditListDialog after a lost answer", () => {
  const { check } = messages.common.outcome;

  it("settles a description edit although the name was changed elsewhere", async () => {
    const onOpenChange = vi.fn();
    respondToUpdate = () => {
      serveList({ description: "Нічні книги", name: "Назва з іншої вкладки" });
      return lostAnswer();
    };
    renderDialog(onOpenChange);
    await nameField();

    const description = screen.getByRole("textbox", { name: "Опис" });
    await userEvent.clear(description);
    await userEvent.type(description, "Нічні книги");
    await userEvent.click(saveButton());

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(sentPatch()).toEqual({ description: "Нічні книги" });
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Список оновлено");
  });

  it("recognises a cleared description", async () => {
    const onOpenChange = vi.fn();
    respondToUpdate = () => {
      serveList({ description: null });
      return lostAnswer();
    };
    renderDialog(onOpenChange);
    await nameField();

    await userEvent.clear(screen.getByRole("textbox", { name: "Опис" }));
    await userEvent.click(saveButton());

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("sends nothing again by click or Enter while the sent field differs", async () => {
    const onOpenChange = vi.fn();
    respondToUpdate = lostAnswer;
    renderDialog(onOpenChange);

    await userEvent.type(await nameField(), " удвох");
    await userEvent.click(saveButton());
    const recheck = await screen.findByRole("button", { name: check });

    expect(saveButton()).toBeDisabled();
    await userEvent.click(saveButton());
    await userEvent.type(await nameField(), "{Enter}");
    await userEvent.click(recheck);
    await screen.findByRole("button", { name: check });

    expect(callsOf("PATCH")).toHaveLength(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("keeps what was typed after a lost answer that turns out to be saved", async () => {
    const onOpenChange = vi.fn();
    respondToUpdate = lostAnswer;
    renderDialog(onOpenChange);
    const name = await nameField();
    await userEvent.clear(name);
    await userEvent.type(name, "Зимове читання");
    await userEvent.click(saveButton());
    const recheck = await screen.findByRole("button", { name: check });

    await userEvent.type(name, " удвох");
    serveList({ name: "Зимове читання" });
    await userEvent.click(recheck);

    expect(
      await screen.findByText("Попередні зміни збережено. Нові зміни ще не збережені."),
    ).toBeInTheDocument();
    expect(name).toHaveValue("Зимове читання удвох");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(saveButton()).toBeEnabled();
  });
});
