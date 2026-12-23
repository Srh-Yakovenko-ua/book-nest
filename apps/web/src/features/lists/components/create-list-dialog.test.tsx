import "@testing-library/jest-dom/vitest";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeCustomListCard } from "../model/lists.fixtures";
import { CreateListDialog } from "./create-list-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const fetchMock = vi.fn();

let respondToCreate: () => Response;

function createCall() {
  return fetchMock.mock.calls.find(
    ([url, init]) =>
      String(url).includes("/api/lists") && (init?.method ?? "GET").toUpperCase() === "POST",
  ) as [string, RequestInit] | undefined;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function renderDialog(onOpenChange = vi.fn()) {
  return renderWithProviders(<CreateListDialog onOpenChange={onOpenChange} open />);
}

beforeEach(() => {
  respondToCreate = () => jsonResponse(makeCustomListCard());
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/api/lists") && method === "POST") return Promise.resolve(respondToCreate());
    return Promise.reject(new Error(`unexpected ${method} ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CreateListDialog", () => {
  it("blocks creation and flags the field when the name is empty", async () => {
    renderDialog();

    await userEvent.click(screen.getByRole("button", { name: "Створити список" }));

    await waitFor(() =>
      expect(screen.getByLabelText("Назва списку")).toHaveAttribute("aria-invalid", "true"),
    );
    expect(createCall()).toBeUndefined();
  });

  it("blocks creation when the name is shorter than two characters", async () => {
    renderDialog();

    await userEvent.type(screen.getByLabelText("Назва списку"), "A");
    await userEvent.click(screen.getByRole("button", { name: "Створити список" }));

    await waitFor(() =>
      expect(screen.getByLabelText("Назва списку")).toHaveAttribute("aria-invalid", "true"),
    );
    expect(createCall()).toBeUndefined();
  });

  it("submits the trimmed name and description and confirms with a toast", async () => {
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.type(screen.getByLabelText("Назва списку"), "Осіннє читання");
    await userEvent.type(screen.getByLabelText("Опис"), "Затишні книги");
    await userEvent.click(screen.getByRole("button", { name: "Створити список" }));

    await waitFor(() => expect(createCall()).toBeDefined());
    expect(JSON.parse(String(createCall()?.[1].body))).toEqual({
      description: "Затишні книги",
      name: "Осіннє читання",
    });
    expect(toast.success).toHaveBeenCalledWith("Список створено");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("explains markup in the description next to the field", async () => {
    renderDialog();

    await userEvent.type(screen.getByLabelText("Назва списку"), "Осіннє читання");
    await userEvent.type(screen.getByLabelText("Опис"), "<b>Затишні</b>");
    await userEvent.click(screen.getByRole("button", { name: "Створити список" }));

    expect(await screen.findByText("Приберіть HTML-розмітку.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Опис")).toHaveFocus());
    expect(createCall()).toBeUndefined();
  });

  it("does not offer to send again when the answer was lost", async () => {
    const onOpenChange = vi.fn();
    respondToCreate = () => jsonResponse({ message: "gateway" }, 502);
    renderDialog(onOpenChange);

    await userEvent.type(screen.getByLabelText("Назва списку"), "Осіннє читання");
    await userEvent.click(screen.getByRole("button", { name: "Створити список" }));

    expect(await screen.findByText(messages.common.outcome.unresolved)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Створити список" })).toBeDisabled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("surfaces a duplicate-name error when the server responds with a conflict", async () => {
    respondToCreate = () => jsonResponse({ message: "duplicate" }, 409);
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);

    await userEvent.type(screen.getByLabelText("Назва списку"), "Осіннє читання");
    await userEvent.click(screen.getByRole("button", { name: "Створити список" }));

    expect(await screen.findByText("Список із такою назвою вже існує")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

describe("CreateListDialog and the browser Back button", () => {
  const discardChanges = messages.common.discardChanges;

  it("asks before Back throws away a typed name and keeps it on Continue", async () => {
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);
    const name = screen.getByLabelText("Назва списку");
    await userEvent.type(name, "Зимове читання");

    act(() => window.history.back());
    await userEvent.click(await screen.findByRole("button", { name: discardChanges.cancel }));

    expect(name).toHaveValue("Зимове читання");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes once when leaving by Back is confirmed", async () => {
    const onOpenChange = vi.fn();
    renderDialog(onOpenChange);
    await userEvent.type(screen.getByLabelText("Назва списку"), "Зимове читання");

    act(() => window.history.back());
    await userEvent.click(await screen.findByRole("button", { name: discardChanges.confirm }));

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(createCall()).toBeUndefined();
  });

  it("adds no history entry while the form is untouched", () => {
    const pushState = vi.spyOn(window.history, "pushState");
    renderDialog();

    expect(pushState).not.toHaveBeenCalled();
    pushState.mockRestore();
  });
});
