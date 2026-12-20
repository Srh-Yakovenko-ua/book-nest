import "@testing-library/jest-dom/vitest";
import type { ReactNode } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/sonner";
import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeDeletionPreview, makeDeletionResult } from "../model/characters.fixtures";
import { CharacterDetailsActionsMenu } from "./character-details-actions-menu";

const push = vi.fn();
const replace = vi.fn();
const router = { push, replace };

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: { children: ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  useRouter: () => router,
}));

const copy = messages.characters;
const CHARACTER_ID = "11111111-1111-4111-8111-111111111111";

const fetchMock = vi.fn();
let settleDeletion: (response: Response) => void = () => {};

function deleteRequestUrls(): string[] {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === "DELETE")
    .map(([input]) => String(input));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

async function openDeleteConfirmation(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole("button", { name: copy.card.menu }));
  await userEvent.click(await screen.findByRole("menuitem", { name: copy.page.deleteAction }));
  const dialog = await screen.findByRole("alertdialog", { name: copy.delete.confirmTitle });
  const confirm = within(dialog).getByRole("button", { name: copy.delete.confirmAction });
  await waitFor(() => expect(confirm).toBeEnabled());
  return dialog;
}

function renderMenu() {
  renderWithProviders(<Toaster />);
  return renderWithProviders(
    <CharacterDetailsActionsMenu
      editHref={`/characters/${CHARACTER_ID}/edit`}
      target={{ characterId: CHARACTER_ID, name: "Геральт" }}
    />,
  );
}

beforeEach(() => {
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => "reader-a",
    onRefreshFailed: () => undefined,
    refresh: () => Promise.resolve("token"),
  });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/deletion-preview")) {
      return Promise.resolve(jsonResponse(makeDeletionPreview()));
    }
    if (init?.method === "DELETE") {
      return new Promise<Response>((resolve) => {
        settleDeletion = resolve;
      });
    }
    return Promise.reject(new Error(`unexpected fetch: ${url}`));
  });
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("CharacterDetailsActionsMenu", () => {
  it("offers the edit and the global delete in that order", async () => {
    renderMenu();

    await userEvent.click(screen.getByRole("button", { name: copy.card.menu }));

    const items = await screen.findAllByRole("menuitem");

    expect(items.map((item) => item.textContent)).toEqual([copy.page.edit, copy.page.deleteAction]);
  });

  it("names the character in the deletion confirmation", async () => {
    renderMenu();

    const dialog = await openDeleteConfirmation();

    expect(
      within(dialog).getByText(copy.delete.scope.replace("{name}", "Геральт")),
    ).toBeInTheDocument();
  });

  it("sends one soft delete when the confirmation is clicked twice", async () => {
    renderMenu();
    const dialog = await openDeleteConfirmation();

    await userEvent.dblClick(
      within(dialog).getByRole("button", { name: copy.delete.confirmAction }),
    );

    await waitFor(() => expect(deleteRequestUrls()).toHaveLength(1));
    expect(deleteRequestUrls()[0]).toContain(`/api/characters/${CHARACTER_ID}`);
  });

  it("shows the pending label and keeps the dialog open on Escape while deleting", async () => {
    renderMenu();
    const dialog = await openDeleteConfirmation();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.delete.confirmAction }));
    expect(
      await within(dialog).findByRole("button", { name: messages.common.pending.deleting }),
    ).toBeDisabled();
    await userEvent.keyboard("{Escape}");

    expect(screen.getByRole("alertdialog", { name: copy.delete.confirmTitle })).toBeInTheDocument();
  });

  it("replaces the route with the character collection after the deletion", async () => {
    renderMenu();
    const dialog = await openDeleteConfirmation();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.delete.confirmAction }));
    await waitFor(() => expect(deleteRequestUrls()).toHaveLength(1));
    settleDeletion(jsonResponse(makeDeletionResult({ characterId: CHARACTER_ID })));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/characters"));
    expect(push).not.toHaveBeenCalled();
  });

  it("offers an undo in the toast that confirms the deletion", async () => {
    renderMenu();
    const dialog = await openDeleteConfirmation();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.delete.confirmAction }));
    await waitFor(() => expect(deleteRequestUrls()).toHaveLength(1));
    settleDeletion(jsonResponse(makeDeletionResult({ characterId: CHARACTER_ID })));

    expect(
      await screen.findByRole("button", {
        name: copy.delete.feedback.restoreCharacter.replace("{name}", "Геральт"),
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.toast.deleted)).toBeInTheDocument();
  });

  it("does not navigate when the deletion settles after the menu unmounts", async () => {
    const view = renderMenu();
    const dialog = await openDeleteConfirmation();

    await userEvent.click(within(dialog).getByRole("button", { name: copy.delete.confirmAction }));
    await waitFor(() => expect(deleteRequestUrls()).toHaveLength(1));
    view.unmount();
    settleDeletion(jsonResponse(makeDeletionResult({ characterId: CHARACTER_ID })));

    expect(await screen.findByText(copy.toast.deleted)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
