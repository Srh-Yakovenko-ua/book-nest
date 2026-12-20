import type { ReactNode } from "react";

import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeReadingGoalDetail, makeReadingGoalView } from "../model/reading-goals.fixtures";
import { GoalDetailActions } from "./goal-detail-actions";

const { replaceMock } = vi.hoisted(() => ({ replaceMock: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), warning: vi.fn() }),
}));

const detail = messages.goals.detail;
const GOAL_PATH = "/api/goals/goal-1";

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function changeRequests(): string[] {
  return fetchMock.mock.calls
    .map(([input, init]) => ({
      method: (init?.method ?? "GET").toUpperCase(),
      path: new URL(String(input), "http://localhost").pathname,
    }))
    .filter(({ method }) => method !== "GET")
    .map(({ method, path }) => `${method} ${path}`);
}

async function openMoreActions() {
  await userEvent.click(screen.getByRole("button", { name: detail.moreActions }));
  return screen.findByRole("menu");
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const path = new URL(String(input), "http://localhost").pathname;
    const method = (init?.method ?? "GET").toUpperCase();
    if (path === `${GOAL_PATH}/archive` && method === "POST") {
      return Promise.resolve(
        new Response(JSON.stringify(makeReadingGoalView({ status: "archived" })), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    }
    if (path === GOAL_PATH && method === "DELETE") {
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    return Promise.reject(new Error(`unexpected ${method} ${path}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("GoalDetailActions more-actions menu", () => {
  it("names its trigger and offers archiving and deletion of an active goal", async () => {
    renderWithProviders(<GoalDetailActions goal={makeReadingGoalDetail()} />);

    const menu = await openMoreActions();

    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual([detail.archive, detail.delete]);
  });

  it("archives from the menu only once the confirmation is accepted", async () => {
    renderWithProviders(<GoalDetailActions goal={makeReadingGoalDetail()} />);

    const menu = await openMoreActions();
    await userEvent.click(within(menu).getByRole("menuitem", { name: detail.archive }));
    const confirmation = await screen.findByRole("alertdialog", {
      name: detail.archiveDialog.title,
    });

    expect(confirmation).toHaveAccessibleDescription(detail.archiveDialog.description);
    expect(changeRequests()).toEqual([]);

    await userEvent.click(
      within(confirmation).getByRole("button", { name: detail.archiveDialog.confirm }),
    );

    await waitFor(() => expect(changeRequests()).toEqual([`POST ${GOAL_PATH}/archive`]));
  });

  it("deletes from the menu only once the confirmation is accepted", async () => {
    renderWithProviders(<GoalDetailActions goal={makeReadingGoalDetail()} />);

    const menu = await openMoreActions();
    await userEvent.click(within(menu).getByRole("menuitem", { name: detail.delete }));
    const confirmation = await screen.findByRole("alertdialog", {
      name: detail.deleteDialog.title,
    });

    expect(changeRequests()).toEqual([]);

    await userEvent.click(
      within(confirmation).getByRole("button", { name: detail.deleteDialog.confirm }),
    );

    await waitFor(() => expect(changeRequests()).toEqual([`DELETE ${GOAL_PATH}`]));
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/goals"));
  });

  it("returns focus to the menu trigger when a confirmation opened from it is cancelled", async () => {
    renderWithProviders(<GoalDetailActions goal={makeReadingGoalDetail()} />);

    const menu = await openMoreActions();
    await userEvent.click(within(menu).getByRole("menuitem", { name: detail.delete }));
    const confirmation = await screen.findByRole("alertdialog", {
      name: detail.deleteDialog.title,
    });
    await userEvent.click(
      within(confirmation).getByRole("button", { name: detail.deleteDialog.cancel }),
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: detail.moreActions })).toHaveFocus(),
    );
    expect(changeRequests()).toEqual([]);
  });

  it("leaves an archived goal only deletion, with no edit or archive", async () => {
    renderWithProviders(
      <GoalDetailActions
        goal={makeReadingGoalDetail({ daysLeft: null, pace: null, status: "archived" })}
      />,
    );

    expect(screen.queryByRole("button", { name: detail.edit })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: detail.archive })).not.toBeInTheDocument();

    const menu = await openMoreActions();

    expect(within(menu).getAllByRole("menuitem")).toHaveLength(1);
    expect(within(menu).getByRole("menuitem", { name: detail.delete })).toBeInTheDocument();
  });
});

describe("GoalDetailActions confirmation outcomes", () => {
  function replyTo(method: "DELETE" | "POST", reply: () => Promise<Response>) {
    fetchMock.mockImplementation((_input, init) =>
      (init?.method ?? "GET").toUpperCase() === method
        ? reply()
        : Promise.reject(new Error("unexpected request")),
    );
  }

  function errorResponse(status: number): Promise<Response> {
    return Promise.resolve(
      new Response(JSON.stringify({ message: "boom" }), {
        headers: { "Content-Type": "application/json" },
        status,
      }),
    );
  }

  async function openConfirmation(item: string, title: string) {
    renderWithProviders(<GoalDetailActions goal={makeReadingGoalDetail()} />);
    const menu = await openMoreActions();
    await userEvent.click(within(menu).getByRole("menuitem", { name: item }));
    return screen.findByRole("alertdialog", { name: title });
  }

  it("locks the archive confirmation with its own pending label while archiving", async () => {
    replyTo("POST", () => new Promise(() => undefined));
    const confirmation = await openConfirmation(detail.archive, detail.archiveDialog.title);

    await userEvent.click(
      within(confirmation).getByRole("button", { name: detail.archiveDialog.confirm }),
    );

    expect(
      await within(confirmation).findByRole("button", { name: detail.archiveDialog.pending }),
    ).toBeDisabled();
    expect(
      within(confirmation).getByRole("button", { name: detail.archiveDialog.cancel }),
    ).toBeDisabled();
  });

  it("locks the delete confirmation against Cancel and Escape while deleting", async () => {
    replyTo("DELETE", () => new Promise(() => undefined));
    const confirmation = await openConfirmation(detail.delete, detail.deleteDialog.title);
    await userEvent.click(
      within(confirmation).getByRole("button", { name: detail.deleteDialog.confirm }),
    );
    expect(
      await within(confirmation).findByRole("button", { name: messages.common.pending.deleting }),
    ).toBeDisabled();
    expect(
      within(confirmation).getByRole("button", { name: detail.deleteDialog.cancel }),
    ).toBeDisabled();

    await userEvent.keyboard("{Escape}");

    expect(
      screen.getByRole("alertdialog", { name: detail.deleteDialog.title }),
    ).toBeInTheDocument();
  });

  it("keeps the delete confirmation open with an inline error when the server rejects it", async () => {
    replyTo("DELETE", () => errorResponse(409));
    const confirmation = await openConfirmation(detail.delete, detail.deleteDialog.title);

    await userEvent.click(
      within(confirmation).getByRole("button", { name: detail.deleteDialog.confirm }),
    );

    expect(await within(confirmation).findByRole("alert")).toHaveTextContent(
      messages.goals.toast.error,
    );
    expect(replaceMock).not.toHaveBeenCalled();
    expect(
      within(confirmation).getByRole("button", { name: detail.deleteDialog.confirm }),
    ).toBeEnabled();
  });

  it("keeps the archive confirmation open with an inline error when the server rejects it", async () => {
    replyTo("POST", () => errorResponse(409));
    const confirmation = await openConfirmation(detail.archive, detail.archiveDialog.title);

    await userEvent.click(
      within(confirmation).getByRole("button", { name: detail.archiveDialog.confirm }),
    );

    expect(await within(confirmation).findByRole("alert")).toHaveTextContent(
      messages.goals.toast.error,
    );
  });

  it("closes and admits an unknown outcome when the delete fails on the server", async () => {
    replyTo("DELETE", () => errorResponse(500));
    const confirmation = await openConfirmation(detail.delete, detail.deleteDialog.title);

    await userEvent.click(
      within(confirmation).getByRole("button", { name: detail.deleteDialog.confirm }),
    );

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(toast.warning).toHaveBeenCalledWith(
      messages.common.outcome.unknownTitle,
      expect.anything(),
    );
    expect(replaceMock).not.toHaveBeenCalled();
  });
});
