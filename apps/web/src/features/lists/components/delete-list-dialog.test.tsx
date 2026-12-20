import type { ReactNode } from "react";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import { act } from "react";
import { toast, Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerAuthBridge } from "@/lib/auth-bridge";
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

import { makeCustomListCard } from "../model/lists.fixtures";
import { DeleteListDialog } from "./delete-list-dialog";

const LIST = { id: "11111111-1111-4111-8111-111111111111", name: "Фентезі" };
const GOAL_ID = "22222222-2222-4222-8222-222222222222";
const DELETED_AT = "2026-12-19T10:00:00.000Z";
const LIST_PATH = `/api/lists/${LIST.id}`;
const PREVIEW_PATH = `${LIST_PATH}/deletion-preview`;
const RESTORE_PATH = `${LIST_PATH}/restore`;

const copy = messages.lists.manage.delete;
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let respondToPreview: () => Response;
let respondToDelete: () => Response;

async function confirmDelete() {
  const dialog = await screen.findByRole("alertdialog", { name: copy.title });
  const confirm = within(dialog).getByRole("button", { name: copy.confirm });
  await waitFor(() => expect(confirm).toBeEnabled());
  await userEvent.click(confirm);
}

function eligiblePreview(retainedGoals = { archived: 0, completed: 0, expired: 0 }) {
  return { eligibility: "eligible", listId: LIST.id, retainedGoals };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function openDialog(queryClient = createTestQueryClient(), onDeleted = vi.fn()) {
  return renderWithProviders(
    <DeleteListDialog list={LIST} onDeleted={onDeleted} onOpenChange={vi.fn()} />,
    { queryClient },
  );
}

function requestsTo(path: string, method: string): URL[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init?.method ?? "GET").toUpperCase() === method)
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === path);
}

beforeEach(() => {
  respondToPreview = () => jsonResponse(eligiblePreview());
  respondToDelete = () =>
    jsonResponse({ deletedAt: DELETED_AT, listId: LIST.id, purgeAt: "2027-01-18T10:00:00.000Z" });
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => "99999999-9999-4999-8999-999999999999",
    onRefreshFailed: () => undefined,
    refresh: () => Promise.reject(new Error("no refresh")),
  });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const { pathname } = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (pathname === PREVIEW_PATH && method === "GET") return Promise.resolve(respondToPreview());
    if (pathname === LIST_PATH && method === "DELETE") return Promise.resolve(respondToDelete());
    if (pathname === RESTORE_PATH && method === "POST") {
      return Promise.resolve(jsonResponse(makeCustomListCard({ id: LIST.id, name: LIST.name })));
    }
    return Promise.reject(new Error(`unexpected ${method} ${pathname}`));
  });
});

afterEach(() => {
  clearRecoveryFeedback();
  toast.dismiss();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeleteListDialog", () => {
  it("asks for a fresh preview every time the dialog opens", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryDefaults(["/api/lists"], { gcTime: Number.POSITIVE_INFINITY });
    const view = openDialog(queryClient);
    await waitFor(() => expect(requestsTo(PREVIEW_PATH, "GET")).toHaveLength(1));
    view.unmount();

    openDialog(queryClient);

    await waitFor(() => expect(requestsTo(PREVIEW_PATH, "GET")).toHaveLength(2));
  });

  it("lists only the kinds of retained goals the list actually has", async () => {
    respondToPreview = () =>
      jsonResponse(eligiblePreview({ archived: 1, completed: 2, expired: 0 }));
    openDialog();

    expect(await screen.findByText(/2 завершені цілі і 1 архівна ціль/)).toBeInTheDocument();
    expect(screen.queryByText(/прострочен/)).not.toBeInTheDocument();
  });

  it("shows no retained goals note when the list has none", async () => {
    openDialog();
    const dialog = await screen.findByRole("alertdialog", { name: copy.title });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: copy.confirm })).toBeEnabled(),
    );

    expect(screen.queryByText(/Історія цілей залишиться/)).not.toBeInTheDocument();
  });

  it("blocks the delete of a list behind an active goal and links to that goal", async () => {
    respondToPreview = () =>
      jsonResponse({
        activeGoalId: GOAL_ID,
        code: "list_delete_active_goal",
        eligibility: "blocked",
        listId: LIST.id,
        retainedGoals: { archived: 0, completed: 0, expired: 0 },
      });
    openDialog();

    const dialog = await screen.findByRole("alertdialog", { name: copy.blockedTitle });
    expect(within(dialog).queryByRole("button", { name: copy.confirm })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: copy.viewGoal })).toHaveAttribute(
      "href",
      `/goals/${GOAL_ID}`,
    );
  });

  it("offers only closing when the goal status of the list cannot be checked", async () => {
    respondToPreview = () =>
      jsonResponse({
        code: "list_delete_goal_status_unavailable",
        eligibility: "unavailable",
        listId: LIST.id,
      });
    openDialog();

    const dialog = await screen.findByRole("alertdialog", { name: copy.blockedTitle });
    expect(within(dialog).getByText(copy.blockedUnavailable)).toBeInTheDocument();
    expect(within(dialog).getAllByRole("button")).toHaveLength(1);
    expect(within(dialog).getByRole("button", { name: messages.common.close })).toBeInTheDocument();
    expect(within(dialog).queryByRole("link")).not.toBeInTheDocument();
  });

  it("swaps to the blocked view with the goal link when the delete answers 409", async () => {
    respondToDelete = () =>
      jsonResponse(
        {
          code: "list_delete_active_goal",
          details: { goalId: GOAL_ID },
          message: "List is the source of an active goal",
        },
        409,
      );
    openDialog();

    await confirmDelete();

    const dialog = await screen.findByRole("alertdialog", { name: copy.blockedTitle });
    expect(within(dialog).queryByRole("button", { name: copy.confirm })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: copy.viewGoal })).toHaveAttribute(
      "href",
      `/goals/${GOAL_ID}`,
    );
  });

  it("restores the deleted list with the deletion time it was given", async () => {
    renderWithProviders(<Toaster />);
    const onDeleted = vi.fn();
    const view = openDialog(createTestQueryClient(), onDeleted);
    await confirmDelete();
    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
    view.unmount();

    await userEvent.click(
      await screen.findByRole("button", { name: `Відновити список «${LIST.name}»` }),
    );

    await waitFor(() => expect(requestsTo(RESTORE_PATH, "POST")).toHaveLength(1));
    expect(requestsTo(RESTORE_PATH, "POST")[0]?.searchParams.get("expectedDeletedAt")).toBe(
      DELETED_AT,
    );
  });

  it("only closes when the reader signs out while the delete is pending", async () => {
    const answerDelete = respondToDelete;
    respondToDelete = () => {
      clearRecoveryFeedback();
      return answerDelete();
    };
    renderWithProviders(<Toaster />);
    const onDeleted = vi.fn();
    const onOpenChange = vi.fn();
    renderWithProviders(
      <DeleteListDialog list={LIST} onDeleted={onDeleted} onOpenChange={onOpenChange} />,
    );

    await confirmDelete();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.queryByText(messages.lists.manage.toast.deleted)).not.toBeInTheDocument();
  });
});
