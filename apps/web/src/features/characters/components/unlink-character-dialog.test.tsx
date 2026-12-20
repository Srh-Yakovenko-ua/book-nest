import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { CHARACTER_ERROR_CODES } from "@app/shared";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import { Toaster } from "@/components/ui/sonner";
import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { characterKeys } from "../api/character-keys";
import { makeUnlinkPreview } from "../model/characters.fixtures";
import { UnlinkCharacterDialog } from "./unlink-character-dialog";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CHARACTER_ID = "11111111-1111-4111-8111-111111111111";
const PREVIEW_PATH = `/api/books/${BOOK_ID}/characters/${CHARACTER_ID}/unlink-preview`;
const UNLINK_PATH = `/api/books/${BOOK_ID}/characters/${CHARACTER_ID}`;
const copy = messages.characters.unlink;
const confirmationCopy = messages.common.confirmation;
const toastCopy = messages.characters.toast;
const CHARACTER_DETAILS_PROBE = [...characterKeys.detailsScope(CHARACTER_ID), "probe"];
const CHANGED_PREVIEW = makeUnlinkPreview({
  aliasCount: 1,
  expectedImpact: "changed-impact-fingerprint",
  factCount: 9,
  roleCount: 2,
});
const SESSION_ENDINGS = [
  { endSession: clearRecoveryFeedback, way: "signed out" },
  { endSession: () => signInAs("reader-b"), way: "switched accounts" },
];

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let previewRequests: string[];
let respondToPreview: () => Promise<Response>;
let respondToUnlink: () => Promise<Response>;
let unlinkRequests: number;

function confirmButton(): HTMLElement {
  return screen.getByRole("button", { name: copy.confirmAction });
}

function deferredResponse() {
  let fail: (error: Error) => void = () => undefined;
  let release: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((resolve, reject) => {
    fail = reject;
    release = resolve;
  });
  return { fail, promise, release };
}

function dialogTree(props: Partial<Parameters<typeof UnlinkCharacterDialog>[0]> = {}) {
  return (
    <>
      <UnlinkCharacterDialog
        names={{ book: "Відьмак", character: "Цирі" }}
        onOpenChange={vi.fn()}
        onUnlinked={vi.fn()}
        open
        scope={{ bookId: BOOK_ID, characterId: CHARACTER_ID }}
        {...props}
      />
      <Toaster />
    </>
  );
}

function impactChangedConflict(details?: { preview: object }): Response {
  const conflict = { code: CHARACTER_ERROR_CODES.impactChanged, details, message: "changed" };
  return jsonResponse(conflict, 409);
}

function impactChangedOnServer(details?: { preview: object }): () => Promise<Response> {
  return () => {
    respondToUnlink = () => Promise.resolve(new Response(null, { status: 204 }));
    return Promise.resolve(impactChangedConflict(details));
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function renderDialog(props: Partial<Parameters<typeof UnlinkCharacterDialog>[0]> = {}) {
  return renderWithProviders(dialogTree(props));
}

function sentImpacts() {
  return fetchMock.mock.calls.flatMap(([input, init]) =>
    init?.method === "DELETE"
      ? [new URL(String(input), "http://localhost").searchParams.get("expectedImpact")]
      : [],
  );
}

function signInAs(userId: string) {
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => userId,
    onRefreshFailed: () => undefined,
    refresh: () => Promise.resolve("token"),
  });
}

beforeEach(() => {
  signInAs("reader-a");
  previewRequests = [];
  respondToPreview = () =>
    Promise.resolve(jsonResponse(makeUnlinkPreview({ aliasCount: 1, factCount: 7, roleCount: 2 })));
  unlinkRequests = 0;
  respondToUnlink = () => Promise.resolve(new Response(null, { status: 204 }));
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === UNLINK_PATH && init?.method === "DELETE") {
      unlinkRequests += 1;
      return respondToUnlink();
    }
    if (url.pathname !== PREVIEW_PATH) {
      return Promise.reject(new Error(`unexpected ${url.pathname}`));
    }
    previewRequests.push(url.pathname);
    return respondToPreview();
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
});

describe("UnlinkCharacterDialog impact", () => {
  it("lists the facts, roles and names this book loses, counted by the server", async () => {
    renderDialog();

    expect(await screen.findByText("7 фактів")).toBeInTheDocument();
    expect(screen.getByText("2 ролі")).toBeInTheDocument();
    expect(screen.getByText("1 ім’я")).toBeInTheDocument();
  });

  it("asks for the unlink preview of that character in that book", async () => {
    renderDialog();

    await screen.findByText("7 фактів");

    expect(previewRequests).toEqual([PREVIEW_PATH]);
  });

  it("omits the categories the book does not lose", async () => {
    respondToPreview = () => Promise.resolve(jsonResponse(makeUnlinkPreview({ factCount: 7 })));
    renderDialog();

    await screen.findByText("7 фактів");

    expect(screen.queryByText(/рол/)).not.toBeInTheDocument();
    expect(screen.queryByText(/ім’я|імен/)).not.toBeInTheDocument();
  });

  it("says plainly that nothing is lost when every count is zero", async () => {
    respondToPreview = () => Promise.resolve(jsonResponse(makeUnlinkPreview()));
    renderDialog();

    expect(await screen.findByText(copy.nothingLost)).toBeInTheDocument();
    expect(screen.queryByText(/^0 /)).not.toBeInTheDocument();
  });

  it("always warns about uncounted hidden records without giving a number", async () => {
    respondToPreview = () => Promise.resolve(jsonResponse(makeUnlinkPreview()));
    renderDialog();

    expect(await screen.findByText(copy.hiddenScope)).toBeInTheDocument();
  });

  it("says how many notes stay but lose their link to the character in this book", async () => {
    respondToPreview = () =>
      Promise.resolve(jsonResponse(makeUnlinkPreview({ unlinkedNoteCount: 1 })));
    renderDialog();

    expect(
      await screen.findByText(
        "1 нотатка залишиться, але більше не буде пов’язана з персонажем у цій книзі.",
      ),
    ).toBeInTheDocument();
  });

  it("says the relationship details of this book are kept", async () => {
    respondToPreview = () =>
      Promise.resolve(jsonResponse(makeUnlinkPreview({ retainedRelationshipBookStateCount: 3 })));
    renderDialog();

    expect(
      await screen.findByText(
        "Подробиці 3 стосунків для цієї книги збережуться, їх можна буде редагувати.",
      ),
    ).toBeInTheDocument();
  });

  it("mentions neither notes nor relationship details when none is kept", async () => {
    respondToPreview = () => Promise.resolve(jsonResponse(makeUnlinkPreview()));
    renderDialog();

    await screen.findByText(copy.nothingLost);

    expect(screen.queryByText(/нотат/)).not.toBeInTheDocument();
    expect(screen.queryByText(/стосунк/)).not.toBeInTheDocument();
  });

  it("keeps Confirm disabled until the preview is loaded", async () => {
    const preview = deferredResponse();
    respondToPreview = () => preview.promise;
    renderDialog();

    expect(await screen.findByText(confirmationCopy.previewLoading)).toBeInTheDocument();
    expect(confirmButton()).toBeDisabled();

    preview.release(jsonResponse(makeUnlinkPreview({ factCount: 7 })));

    await waitFor(() => expect(confirmButton()).toBeEnabled());
  });

  it("keeps Confirm disabled when the preview fails instead of claiming nothing is lost", async () => {
    respondToPreview = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));
    renderDialog();

    expect(
      await screen.findByRole("button", { name: confirmationCopy.retryPreview }),
    ).toBeInTheDocument();
    expect(confirmButton()).toBeDisabled();
    expect(screen.queryByText(copy.nothingLost)).not.toBeInTheDocument();
  });

  it("lets the user confirm once a retried preview loads", async () => {
    respondToPreview = () => Promise.resolve(jsonResponse({ message: "boom" }, 500));
    const onUnlinked = vi.fn();
    renderDialog({ onUnlinked });
    const retry = await screen.findByRole("button", { name: confirmationCopy.retryPreview });
    respondToPreview = () => Promise.resolve(jsonResponse(makeUnlinkPreview({ factCount: 7 })));

    await userEvent.click(retry);
    await screen.findByText("7 фактів");
    expect(previewRequests).toHaveLength(2);
    await userEvent.click(confirmButton());

    await waitFor(() => expect(onUnlinked).toHaveBeenCalledTimes(1));
    expect(unlinkRequests).toBe(1);
  });
});

describe("UnlinkCharacterDialog wording and pending state", () => {
  it("asks about unlinking in the title and names the character and the book", async () => {
    renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: copy.confirmTitle });

    expect(within(dialog).getByText(/«Цирі».*«Відьмак»/)).toBeInTheDocument();
  });

  it("says the character and its global profile stay", async () => {
    renderDialog();

    expect(await screen.findByText(copy.characterKept)).toBeInTheDocument();
  });

  it("shows the pending label on a disabled confirm while unlinking", async () => {
    const unlink = deferredResponse();
    respondToUnlink = () => unlink.promise;
    renderDialog();
    await screen.findByText("7 фактів");

    await userEvent.click(confirmButton());

    const dialog = screen.getByRole("alertdialog");
    expect(await within(dialog).findByRole("button", { name: copy.unlinking })).toBeDisabled();
    unlink.release(new Response(null, { status: 204 }));
  });

  it("ignores Escape while unlinking", async () => {
    const unlink = deferredResponse();
    respondToUnlink = () => unlink.promise;
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange });
    await screen.findByText("7 фактів");
    await userEvent.click(confirmButton());
    await screen.findByRole("button", { name: copy.unlinking });

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).not.toHaveBeenCalled();
    unlink.release(new Response(null, { status: 204 }));
  });
});

describe("UnlinkCharacterDialog outcome", () => {
  it("confirms the unlink with a success toast and hands control back", async () => {
    const onUnlinked = vi.fn();
    renderDialog({ onUnlinked });
    await screen.findByText("7 фактів");

    await userEvent.click(confirmButton());

    expect(await screen.findByText(toastCopy.unlinked)).toBeInTheDocument();
    expect(onUnlinked).toHaveBeenCalledTimes(1);
    expect(unlinkRequests).toBe(1);
  });

  it("keeps the dialog open with an inline error when the server rejects the unlink", async () => {
    respondToUnlink = () => Promise.resolve(jsonResponse({ message: "conflict" }, 409));
    const onOpenChange = vi.fn();
    const onUnlinked = vi.fn();
    renderDialog({ onOpenChange, onUnlinked });
    await screen.findByText("7 фактів");

    await userEvent.click(confirmButton());

    const dialog = screen.getByRole("alertdialog");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(toastCopy.unlinkError);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onUnlinked).not.toHaveBeenCalled();
    expect(confirmButton()).toBeEnabled();
  });

  it("closes, admits an unknown outcome and refreshes the character when the server fails", async () => {
    respondToUnlink = () => Promise.resolve(jsonResponse({ message: "boom" }, 502));
    const onOpenChange = vi.fn();
    const onUnlinked = vi.fn();
    const { queryClient } = renderDialog({ onOpenChange, onUnlinked });
    queryClient.setQueryDefaults(CHARACTER_DETAILS_PROBE, { gcTime: Infinity });
    queryClient.setQueryData(CHARACTER_DETAILS_PROBE, { marker: "character" });
    await screen.findByText("7 фактів");

    await userEvent.click(confirmButton());

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onUnlinked).not.toHaveBeenCalled();
    expect(screen.queryByText(toastCopy.unlinkError)).not.toBeInTheDocument();
    expect(queryClient.getQueryState(CHARACTER_DETAILS_PROBE)?.isInvalidated).toBe(true);
  });

  it("sends the impact fingerprint of the preview the user confirmed", async () => {
    renderDialog();
    await screen.findByText("7 фактів");

    await userEvent.click(confirmButton());

    await waitFor(() => expect(sentImpacts()).toEqual(["unlink-impact-fingerprint"]));
  });

  it("keeps the dialog open with the changed impact and its new counts when the impact changed", async () => {
    respondToUnlink = impactChangedOnServer({ preview: CHANGED_PREVIEW });
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange });
    await screen.findByText("7 фактів");

    await userEvent.click(confirmButton());

    const dialog = screen.getByRole("alertdialog");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(copy.impactChanged);
    expect(within(dialog).getByText("9 фактів")).toBeInTheDocument();
    expect(within(dialog).queryByText("7 фактів")).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.queryByText(messages.common.outcome.unknownTitle)).not.toBeInTheDocument();
    expect(previewRequests).toHaveLength(1);
  });

  it("never shows the impact check again when the changed impact came with new counts", async () => {
    const unlink = deferredResponse();
    respondToUnlink = () => unlink.promise;
    renderDialog();
    await screen.findByText("7 фактів");
    await userEvent.click(confirmButton());
    const dialog = screen.getByRole("alertdialog");
    await within(dialog).findByRole("button", { name: copy.unlinking });
    const checkingSeen: boolean[] = [];

    unlink.release(impactChangedConflict({ preview: CHANGED_PREVIEW }));

    await waitFor(() => {
      checkingSeen.push(screen.queryByText(confirmationCopy.previewLoading) !== null);
      expect(within(dialog).getByRole("alert")).toHaveTextContent(copy.impactChanged);
    });
    expect(checkingSeen).not.toContain(true);
    expect(within(dialog).getByText("9 фактів")).toBeInTheDocument();
  });

  it("loads the preview again when the impact changed and the server sent no new preview", async () => {
    respondToUnlink = impactChangedOnServer();
    renderDialog();
    await screen.findByText("7 фактів");
    respondToPreview = () => Promise.resolve(jsonResponse(CHANGED_PREVIEW));

    await userEvent.click(confirmButton());

    expect(await screen.findByText("9 фактів")).toBeInTheDocument();
    expect(previewRequests).toHaveLength(2);
  });

  it("sends the new fingerprint when the user confirms the changed impact", async () => {
    respondToUnlink = impactChangedOnServer({ preview: CHANGED_PREVIEW });
    const onUnlinked = vi.fn();
    renderDialog({ onUnlinked });
    await screen.findByText("7 фактів");
    await userEvent.click(confirmButton());
    await within(screen.getByRole("alertdialog")).findByRole("alert");
    await waitFor(() => expect(confirmButton()).toBeEnabled());
    expect(previewRequests).toHaveLength(1);

    await userEvent.click(confirmButton());

    await waitFor(() => expect(onUnlinked).toHaveBeenCalledTimes(1));
    expect(sentImpacts()).toEqual(["unlink-impact-fingerprint", "changed-impact-fingerprint"]);
  });

  it("checks the impact again when the dialog reopens after the impact changed", async () => {
    respondToUnlink = impactChangedOnServer({ preview: CHANGED_PREVIEW });
    const view = renderDialog();
    await screen.findByText("7 фактів");
    await userEvent.click(confirmButton());
    await within(screen.getByRole("alertdialog")).findByRole("alert");
    await userEvent.click(screen.getByRole("button", { name: confirmationCopy.cancel }));
    view.rerender(dialogTree({ open: false }));

    view.rerender(dialogTree({ open: true }));

    expect(await screen.findByText("7 фактів")).toBeInTheDocument();
    expect(previewRequests).toHaveLength(2);
  });

  it("does not check the impact again while the unlink is in flight", async () => {
    const unlink = deferredResponse();
    respondToUnlink = () => unlink.promise;
    const { queryClient } = renderDialog();
    await screen.findByText("7 фактів");
    await userEvent.click(confirmButton());
    await screen.findByRole("button", { name: copy.unlinking });

    await act(() => queryClient.invalidateQueries({ queryKey: characterKeys.all }));

    expect(previewRequests).toHaveLength(1);
  });
});

describe("UnlinkCharacterDialog after sign-out", () => {
  it("only closes after an unlink that succeeds after the user signed out", async () => {
    const unlink = deferredResponse();
    respondToUnlink = () => unlink.promise;
    const onOpenChange = vi.fn();
    const onUnlinked = vi.fn();
    renderDialog({ onOpenChange, onUnlinked });
    await screen.findByText("7 фактів");
    await userEvent.click(confirmButton());
    await screen.findByRole("button", { name: copy.unlinking });

    clearRecoveryFeedback();
    unlink.release(new Response(null, { status: 204 }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    toast("Toast queue flushed");
    await screen.findByText("Toast queue flushed");

    expect(onUnlinked).not.toHaveBeenCalled();
    expect(screen.queryByText(toastCopy.unlinked)).not.toBeInTheDocument();
  });

  it("stays silent about an unknown unlink outcome after the user signed out", async () => {
    const unlink = deferredResponse();
    respondToUnlink = () => unlink.promise;
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange });
    await screen.findByText("7 фактів");
    await userEvent.click(confirmButton());
    await screen.findByRole("button", { name: copy.unlinking });

    clearRecoveryFeedback();
    unlink.fail(new TypeError("Failed to fetch"));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    toast("Toast queue flushed");
    await screen.findByText("Toast queue flushed");

    expect(screen.queryByText(messages.common.outcome.unknownTitle)).not.toBeInTheDocument();
  });

  it.each(SESSION_ENDINGS)(
    "only closes when the impact turns out to have changed after the user $way",
    async ({ endSession }) => {
      const unlink = deferredResponse();
      respondToUnlink = () => unlink.promise;
      const onOpenChange = vi.fn();
      const onUnlinked = vi.fn();
      renderDialog({ onOpenChange, onUnlinked });
      await screen.findByText("7 фактів");
      await userEvent.click(confirmButton());
      await screen.findByRole("button", { name: copy.unlinking });

      endSession();
      unlink.release(impactChangedConflict({ preview: CHANGED_PREVIEW }));
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
      toast("Toast queue flushed");
      await screen.findByText("Toast queue flushed");

      const notifications = screen.getByRole("region", { hidden: true, name: /Notifications/ });
      expect(within(notifications).getAllByRole("listitem", { hidden: true })).toHaveLength(1);
      expect(screen.queryByText(copy.impactChanged)).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(onUnlinked).not.toHaveBeenCalled();
      expect(sentImpacts()).toEqual(["unlink-impact-fingerprint"]);
    },
  );
});
