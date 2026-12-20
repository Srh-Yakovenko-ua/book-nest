import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { CHARACTER_ERROR_CODES } from "@app/shared";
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
import { renderWithProviders, screen, userEvent, within } from "@/test-utils";

import {
  makeCharacterDetails,
  makeDeletionPreview,
  makeDeletionResult,
} from "../model/characters.fixtures";
import { DeleteCharacterDialog } from "./delete-character-dialog";

const CHARACTER_ID = "11111111-1111-4111-8111-111111111111";
const DELETED_AT = "2026-07-23T10:00:00.000Z";
const copy = messages.characters.delete;
const toastCopy = messages.characters.toast;
const pendingCopy = messages.common.pending;
const confirmationCopy = messages.common.confirmation;
const SESSION_ENDINGS = [
  { endSession: clearRecoveryFeedback, way: "signed out" },
  { endSession: () => signInAs("reader-b"), way: "switched accounts" },
];
const fetchMock = vi.fn();

function deleteCalls() {
  return fetchMock.mock.calls.filter(([input, init]) => isDeleteRequest(input, init));
}

function dialogProps(props: Partial<Parameters<typeof DeleteCharacterDialog>[0]> = {}) {
  return {
    characterId: CHARACTER_ID,
    characterName: "Цирі",
    onDeleted: vi.fn(),
    onOpenChange: vi.fn(),
    open: true,
    ...props,
  };
}

function impactChanged() {
  return jsonResponse(
    {
      code: CHARACTER_ERROR_CODES.impactChanged,
      details: {
        preview: makeDeletionPreview({ appearanceCount: 5, expectedImpact: "impact-b" }),
      },
      message: "impact changed",
    },
    409,
  );
}

function isDeleteRequest(input: RequestInfo | URL, init?: RequestInit) {
  return (
    init?.method === "DELETE" && requestUrl(input).pathname === `/api/characters/${CHARACTER_ID}`
  );
}

function isPreviewRequest(input: unknown) {
  return requestUrl(input).pathname === `/api/characters/${CHARACTER_ID}/deletion-preview`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function previewCalls() {
  return fetchMock.mock.calls.filter(([input]) => isPreviewRequest(input));
}

function renderDialog(props: Partial<Parameters<typeof DeleteCharacterDialog>[0]> = {}) {
  return renderWithProviders(
    <>
      <DeleteCharacterDialog {...dialogProps(props)} />
      <Toaster />
    </>,
  );
}

function replyToDelete(responses: (() => Response)[], preview = makeDeletionPreview()) {
  const queue = [...responses];
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    if (isDeleteRequest(input, init)) {
      const next = queue.shift();
      return next === undefined
        ? Promise.reject(new Error("unexpected DELETE"))
        : Promise.resolve(next());
    }
    if (isPreviewRequest(input)) return Promise.resolve(jsonResponse(preview));
    return Promise.reject(new Error(`unexpected ${String(input)}`));
  });
}

function requestUrl(input: unknown): URL {
  return new URL(String(input), "http://localhost");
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
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/deletion-preview")) {
      return Promise.resolve(jsonResponse(makeDeletionPreview({ appearanceCount: 3 })));
    }
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function holdDeleteRequest() {
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    if (isDeleteRequest(input, init)) return new Promise(() => undefined);
    return Promise.resolve(jsonResponse(makeDeletionPreview({ appearanceCount: 3 })));
  });
}

describe("DeleteCharacterDialog", () => {
  it("shows the impact preview once the counts load", async () => {
    renderDialog();

    expect(await screen.findByText("Появи в книгах: 3")).toBeInTheDocument();
  });

  it("deletes with the previewed impact and reports the deletion", async () => {
    const onDeleted = vi.fn();
    replyToDelete(
      [() => jsonResponse(makeDeletionResult({ characterId: CHARACTER_ID }))],
      makeDeletionPreview({ appearanceCount: 3, expectedImpact: "impact-a" }),
    );
    renderDialog({ onDeleted });
    await screen.findByText("Появи в книгах: 3");

    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));

    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    const params = requestUrl(deleteCalls()[0]?.[0]).searchParams;
    expect(params.get("confirm")).toBe("true");
    expect(params.get("expectedImpact")).toBe("impact-a");
  });

  it("names the action in the title and the character in the description", async () => {
    renderDialog();

    const dialog = await screen.findByRole("alertdialog", { name: copy.confirmTitle });

    expect(within(dialog).getByText(/«Цирі»/)).toBeInTheDocument();
  });

  it("shows the pending label on a disabled confirm while deleting", async () => {
    holdDeleteRequest();
    renderDialog();
    await screen.findByText("Появи в книгах: 3");

    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));

    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByRole("button", { name: pendingCopy.deleting })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: confirmationCopy.cancel })).toBeDisabled();
  });

  it("ignores Escape while deleting", async () => {
    const onOpenChange = vi.fn();
    holdDeleteRequest();
    renderDialog({ onOpenChange });
    await screen.findByText("Появи в книгах: 3");
    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes on Escape when no deletion is pending", async () => {
    const onOpenChange = vi.fn();
    renderDialog({ onOpenChange });
    await screen.findByRole("alertdialog");

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("DeleteCharacterDialog impact truthfulness", () => {
  it("names every dependent resource the backend reports", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        jsonResponse(
          makeDeletionPreview({
            appearanceCount: 2,
            formCount: 1,
            groupCount: 3,
            relationshipCount: 4,
            theoryCount: 5,
          }),
        ),
      ),
    );

    renderDialog();

    expect(await screen.findByText("Появи в книгах: 2")).toBeInTheDocument();
    expect(screen.getByText("Форми та втілення: 1")).toBeInTheDocument();
    expect(screen.getByText("Членство у групах: 3")).toBeInTheDocument();
    expect(screen.getByText("Зв’язки з іншими персонажами: 4")).toBeInTheDocument();
    expect(screen.getByText("Теорії: 5")).toBeInTheDocument();
  });

  it("omits the categories that are empty", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        jsonResponse(
          makeDeletionPreview({ aliasCount: 0, appearanceCount: 1, roleCount: 0, tagCount: 0 }),
        ),
      ),
    );

    renderDialog();

    expect(await screen.findByText("Появи в книгах: 1")).toBeInTheDocument();
    expect(screen.queryByText(/^Ролі:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Імена:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Теги:/)).not.toBeInTheDocument();
  });

  it("says so plainly when nothing depends on the character", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        jsonResponse(
          makeDeletionPreview({ aliasCount: 0, appearanceCount: 0, roleCount: 0, tagCount: 0 }),
        ),
      ),
    );

    renderDialog();

    expect(await screen.findByText("Пов’язаних даних немає.")).toBeInTheDocument();
  });

  it("keeps the confirmation locked with a retry when the preview cannot be loaded", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));

    renderDialog();

    expect(
      await screen.findByRole("button", { name: confirmationCopy.retryPreview }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.confirmAction })).toBeDisabled();
  });

  it("names relationship details kept per book among the unavailable data", async () => {
    replyToDelete([], makeDeletionPreview({ relationshipBookStateCount: 4 }));

    renderDialog();

    expect(await screen.findByText("Подробиці стосунків у книгах: 4")).toBeInTheDocument();
  });

  it("says how many notes stay and lose only their link to the character", async () => {
    replyToDelete([], makeDeletionPreview({ unlinkedNoteCount: 2 }));

    renderDialog();

    expect(
      await screen.findByText("2 нотатки залишаться, зникнуть лише їхні зв’язки з персонажем."),
    ).toBeInTheDocument();
  });

  it("does not mention notes when none is linked to the character", async () => {
    replyToDelete([], makeDeletionPreview({ appearanceCount: 3, unlinkedNoteCount: 0 }));

    renderDialog();

    await screen.findByText("Появи в книгах: 3");
    expect(screen.queryByText(/нотат/)).not.toBeInTheDocument();
  });

  it("always warns about uncounted hidden records without giving a number", async () => {
    replyToDelete(
      [],
      makeDeletionPreview({ aliasCount: 0, appearanceCount: 0, roleCount: 0, tagCount: 0 }),
    );

    renderDialog();

    expect(await screen.findByText(copy.hiddenScope)).toBeInTheDocument();
  });
});

describe("DeleteCharacterDialog preview lifecycle", () => {
  it("asks for a fresh preview every time the dialog opens", async () => {
    replyToDelete([]);
    const view = renderDialog();
    await screen.findByText("Появи в книгах: 3");

    view.rerender(
      <>
        <DeleteCharacterDialog {...dialogProps({ open: false })} />
        <Toaster />
      </>,
    );
    view.rerender(
      <>
        <DeleteCharacterDialog {...dialogProps({ open: true })} />
        <Toaster />
      </>,
    );

    await vi.waitFor(() => expect(previewCalls()).toHaveLength(2));
  });

  it("keeps the confirmation disabled while the preview is loading", async () => {
    fetchMock.mockImplementation(() => new Promise(() => undefined));

    renderDialog();

    expect(await screen.findByText(confirmationCopy.previewLoading)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.confirmAction })).toBeDisabled();
  });

  it("enables the confirmation once a retried preview loads", async () => {
    fetchMock
      .mockImplementationOnce(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)))
      .mockImplementation(() =>
        Promise.resolve(jsonResponse(makeDeletionPreview({ appearanceCount: 3 }))),
      );
    renderDialog();

    await userEvent.click(
      await screen.findByRole("button", { name: confirmationCopy.retryPreview }),
    );

    expect(await screen.findByText("Появи в книгах: 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.confirmAction })).toBeEnabled();
    expect(previewCalls()).toHaveLength(2);
  });
});

describe("DeleteCharacterDialog submit outcomes", () => {
  it("replaces the counts with the changed impact and warns inline without retrying", async () => {
    replyToDelete(
      [impactChanged],
      makeDeletionPreview({ appearanceCount: 3, expectedImpact: "impact-a" }),
    );
    renderDialog();
    await screen.findByText("Появи в книгах: 3");

    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));

    expect(await screen.findByText("Появи в книгах: 5")).toBeInTheDocument();
    expect(screen.queryByText("Появи в книгах: 3")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(copy.impactChanged);
    expect(deleteCalls()).toHaveLength(1);
  });

  it("consents to the changed impact on the next confirmation", async () => {
    const onDeleted = vi.fn();
    replyToDelete(
      [impactChanged, () => jsonResponse(makeDeletionResult({ characterId: CHARACTER_ID }))],
      makeDeletionPreview({ appearanceCount: 3, expectedImpact: "impact-a" }),
    );
    renderDialog({ onDeleted });
    await screen.findByText("Появи в книгах: 3");
    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));
    await screen.findByText("Появи в книгах: 5");

    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));

    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(requestUrl(deleteCalls()[1]?.[0]).searchParams.get("expectedImpact")).toBe("impact-b");
  });

  it("keeps the dialog open with an inline error when the server rejects the delete", async () => {
    const onOpenChange = vi.fn();
    replyToDelete([
      () => jsonResponse({ code: CHARACTER_ERROR_CODES.ownershipMismatch, message: "nope" }, 403),
    ]);
    renderDialog({ onOpenChange });
    await screen.findByText("Появи в книгах: 3");

    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));

    expect(await screen.findByRole("alert")).toHaveTextContent(toastCopy.deleteError);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: copy.confirmAction })).toBeEnabled();
  });

  it("treats a delete of a character that is already gone as done with a warning", async () => {
    const onOpenChange = vi.fn();
    const onDeleted = vi.fn();
    replyToDelete([
      () => jsonResponse({ code: CHARACTER_ERROR_CODES.notFound, message: "gone" }, 404),
    ]);
    renderDialog({ onDeleted, onOpenChange });
    await screen.findByText("Появи в книгах: 3");

    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));

    expect(await screen.findByText(toastCopy.deletedElsewhere)).toBeInTheDocument();
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByText(toastCopy.deleteError)).not.toBeInTheDocument();
  });

  it("closes and admits an unknown outcome when the server fails", async () => {
    const onOpenChange = vi.fn();
    const onDeleted = vi.fn();
    replyToDelete([() => jsonResponse({ message: "boom" }, 500)]);
    renderDialog({ onDeleted, onOpenChange });
    await screen.findByText("Появи в книгах: 3");

    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("offers a restore in the success toast that targets the exact deletion", async () => {
    const onOpenChange = vi.fn();
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      if (isDeleteRequest(input, init)) {
        return Promise.resolve(
          jsonResponse(makeDeletionResult({ characterId: CHARACTER_ID, deletedAt: DELETED_AT })),
        );
      }
      if (requestUrl(input).pathname === `/api/characters/${CHARACTER_ID}/restore`) {
        return Promise.resolve(jsonResponse(makeCharacterDetails({ id: CHARACTER_ID })));
      }
      return Promise.resolve(jsonResponse(makeDeletionPreview({ appearanceCount: 3 })));
    });
    const view = renderDialog({ onOpenChange });
    await screen.findByText("Появи в книгах: 3");
    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    view.rerender(
      <>
        <DeleteCharacterDialog {...dialogProps({ onOpenChange, open: false })} />
        <Toaster />
      </>,
    );

    await userEvent.click(
      await screen.findByRole("button", { name: "Відновити персонажа «Цирі»" }),
    );

    expect(await screen.findByText(toastCopy.restored)).toBeInTheDocument();
    const restoreCall = fetchMock.mock.calls.find(
      ([input, init]) => init?.method === "POST" && requestUrl(input).pathname.endsWith("/restore"),
    );
    expect(requestUrl(restoreCall?.[0]).searchParams.get("expectedDeletedAt")).toBe(DELETED_AT);
  });
});

describe("DeleteCharacterDialog after sign-out", () => {
  it("only closes after a deletion that finishes after the user signed out", async () => {
    let releaseDelete: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      if (isDeleteRequest(input, init)) {
        return new Promise<Response>((resolve) => {
          releaseDelete = resolve;
        });
      }
      return Promise.resolve(jsonResponse(makeDeletionPreview({ appearanceCount: 3 })));
    });
    const onDeleted = vi.fn();
    const onOpenChange = vi.fn();
    renderDialog({ onDeleted, onOpenChange });
    await screen.findByText("Появи в книгах: 3");
    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));
    await screen.findByRole("button", { name: pendingCopy.deleting });

    clearRecoveryFeedback();
    releaseDelete(jsonResponse(makeDeletionResult({ characterId: CHARACTER_ID })));
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    toast("Toast queue flushed");
    await screen.findByText("Toast queue flushed");

    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.queryByText(toastCopy.deleted)).not.toBeInTheDocument();
  });

  it("only closes when the character turns out to be already gone after the user signed out", async () => {
    let releaseDelete: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      if (isDeleteRequest(input, init)) {
        return new Promise<Response>((resolve) => {
          releaseDelete = resolve;
        });
      }
      return Promise.resolve(jsonResponse(makeDeletionPreview({ appearanceCount: 3 })));
    });
    const onDeleted = vi.fn();
    const onOpenChange = vi.fn();
    renderDialog({ onDeleted, onOpenChange });
    await screen.findByText("Появи в книгах: 3");
    await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));
    await screen.findByRole("button", { name: pendingCopy.deleting });

    clearRecoveryFeedback();
    releaseDelete(jsonResponse({ code: CHARACTER_ERROR_CODES.notFound, message: "gone" }, 404));
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    toast("Toast queue flushed");
    await screen.findByText("Toast queue flushed");

    expect(onDeleted).not.toHaveBeenCalled();
    expect(screen.queryByText(toastCopy.deletedElsewhere)).not.toBeInTheDocument();
  });

  it.each(SESSION_ENDINGS)(
    "only closes when the impact turns out to have changed after the user $way",
    async ({ endSession }) => {
      let releaseDelete: (response: Response) => void = () => undefined;
      fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
        if (isDeleteRequest(input, init)) {
          return new Promise<Response>((resolve) => {
            releaseDelete = resolve;
          });
        }
        return Promise.resolve(jsonResponse(makeDeletionPreview({ appearanceCount: 3 })));
      });
      const onDeleted = vi.fn();
      const onOpenChange = vi.fn();
      renderDialog({ onDeleted, onOpenChange });
      await screen.findByText("Появи в книгах: 3");
      await userEvent.click(screen.getByRole("button", { name: copy.confirmAction }));
      await screen.findByRole("button", { name: pendingCopy.deleting });

      endSession();
      releaseDelete(impactChanged());
      await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
      toast("Toast queue flushed");
      await screen.findByText("Toast queue flushed");

      const notifications = screen.getByRole("region", { hidden: true, name: /Notifications/ });
      expect(within(notifications).getAllByRole("listitem", { hidden: true })).toHaveLength(1);
      expect(screen.queryByText(copy.impactChanged)).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(onDeleted).not.toHaveBeenCalled();
      expect(deleteCalls()).toHaveLength(1);
    },
  );
});
