import type { Nullable, TimelineEventView } from "@app/shared";
import type { ReactNode } from "react";

import { useState } from "react";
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

import { makeTimelineEventView } from "../model/timeline.fixtures";
import { DeleteEventDialog } from "./delete-event-dialog";

const copy = messages.timeline.deleteDialog;
const toastCopy = messages.timeline.toast;
const CANCEL = messages.common.confirmation.cancel;
const BOOK_ID = "9a1c3e5f-7b2d-4f6a-8c0e-1d3b5f7a9c2e";
const EVENT_ID = "3f6b2d1e-8c4a-4e7b-9a1d-5c2e7f8a9b0c";
const EVENT = makeTimelineEventView({
  bookId: BOOK_ID,
  id: EVENT_ID,
  title: "Геральт прибуває до Визими",
});

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

async function confirmDeletion() {
  await userEvent.click(await screen.findByRole("button", { name: copy.confirmAction }));
}

function deferredResponse() {
  let resolve: (response: Response) => void = () => undefined;
  const promise = new Promise<Response>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

function deleteCalls() {
  return fetchMock.mock.calls.filter(([, init]) => isDelete(init));
}

function deleted(): Promise<Response> {
  return Promise.resolve(new Response(null, { status: 204 }));
}

function DialogHost({
  isMasked,
  onDeleted,
  onOpenChange,
}: {
  isMasked: boolean;
  onDeleted: (eventId: string) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const [event, setEvent] = useState<Nullable<TimelineEventView>>(EVENT);
  return (
    <DeleteEventDialog
      bookId={BOOK_ID}
      event={event}
      isMasked={isMasked}
      onDeleted={onDeleted}
      onOpenChange={(open) => {
        onOpenChange(open);
        if (!open) setEvent(null);
      }}
    />
  );
}

function isDelete(init?: RequestInit) {
  return (init?.method ?? "GET").toUpperCase() === "DELETE";
}

function openDialog({ isMasked = false }: { isMasked?: boolean } = {}) {
  const onOpenChange = vi.fn<(open: boolean) => void>();
  const onDeleted = vi.fn<(eventId: string) => void>();
  renderWithProviders(
    <>
      <DialogHost isMasked={isMasked} onDeleted={onDeleted} onOpenChange={onOpenChange} />
      <Toaster />
    </>,
  );
  return { onDeleted, onOpenChange };
}

function rejected(): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify({ message: "conflict" }), {
      headers: { "Content-Type": "application/json" },
      status: 409,
    }),
  );
}

function replyToDelete(...responses: (() => Promise<Response>)[]) {
  const queue = [...responses];
  fetchMock.mockImplementation((input, init) => {
    const next = isDelete(init) ? queue.shift() : undefined;
    return next === undefined
      ? Promise.reject(new Error(`unexpected fetch: ${String(input)}`))
      : next();
  });
}

beforeEach(() => {
  registerAuthBridge({
    getAccessToken: () => null,
    getUserId: () => "reader-a",
    onRefreshFailed: () => undefined,
    refresh: () => Promise.resolve("token"),
  });
  fetchMock.mockReset();
  replyToDelete(deleted);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  clearRecoveryFeedback();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeleteEventDialog", () => {
  it("names the event it is about to delete and offers the delete action", async () => {
    openDialog();

    const dialog = await screen.findByRole("alertdialog", { name: copy.title });
    expect(
      within(dialog).getByText(copy.namedDescription.replace("{title}", EVENT.title)),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: copy.confirmAction })).toBeEnabled();
  });

  it("describes a masked event generically without its title", async () => {
    openDialog({ isMasked: true });

    const dialog = await screen.findByRole("alertdialog", { name: copy.title });
    expect(within(dialog).getByText(copy.description)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(EVENT.title);
  });

  it("reports the deleted event once the delete succeeds", async () => {
    const { onDeleted } = openDialog();

    await confirmDeletion();

    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(EVENT_ID));
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });

  it("reports no deleted event when the delete is rejected", async () => {
    replyToDelete(rejected);
    const { onDeleted } = openDialog();

    await confirmDeletion();

    const dialog = screen.getByRole("alertdialog", { name: copy.title });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(toastCopy.deleteError);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("puts the initial focus on Cancel", async () => {
    openDialog();

    const cancel = await screen.findByRole("button", { name: CANCEL });
    await waitFor(() => expect(cancel).toHaveFocus());
  });

  it("deletes the event with a single DELETE request", async () => {
    openDialog();

    await confirmDeletion();

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(deleteCalls()).toHaveLength(1);
    expect(new URL(String(deleteCalls()[0]?.[0]), "http://localhost").pathname).toBe(
      `/api/timeline-events/${EVENT_ID}`,
    );
  });

  it("sends one DELETE for a double click", async () => {
    const pending = deferredResponse();
    replyToDelete(() => pending.promise, deleted);
    openDialog();

    await userEvent.dblClick(await screen.findByRole("button", { name: copy.confirmAction }));
    pending.resolve(new Response(null, { status: 204 }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(deleteCalls()).toHaveLength(1);
  });

  it("locks Cancel and Escape while the delete is in flight", async () => {
    const pending = deferredResponse();
    replyToDelete(() => pending.promise);
    const { onOpenChange } = openDialog();

    await confirmDeletion();
    await userEvent.keyboard("{Escape}");

    expect(screen.getByRole("button", { name: CANCEL })).toBeDisabled();
    expect(screen.getByRole("alertdialog", { name: copy.title })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    pending.resolve(new Response(null, { status: 204 }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("explains a rejected delete inline and stays open", async () => {
    replyToDelete(rejected);
    const { onOpenChange } = openDialog();

    await confirmDeletion();

    const dialog = screen.getByRole("alertdialog", { name: copy.title });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(toastCopy.deleteError);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.queryByText(messages.common.outcome.unknownTitle)).not.toBeInTheDocument();
  });

  it("deletes the event when the reader retries a rejected delete", async () => {
    replyToDelete(rejected, deleted);
    const { onOpenChange } = openDialog();
    await confirmDeletion();
    await within(screen.getByRole("alertdialog", { name: copy.title })).findByRole("alert");

    await confirmDeletion();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(deleteCalls()).toHaveLength(2);
    expect(await screen.findByText(toastCopy.deleted)).toBeInTheDocument();
  });

  it.each([
    [
      "the server fails",
      (): Promise<Response> => Promise.resolve(new Response("boom", { status: 500 })),
    ],
    ["the network drops", (): Promise<Response> => Promise.reject(new TypeError("offline"))],
  ])("closes and admits an unknown outcome when %s", async (_case, failure) => {
    replyToDelete(failure);
    openDialog();

    await confirmDeletion();

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.queryByText(toastCopy.deleteError)).not.toBeInTheDocument();
  });

  it("announces the deletion and reports the close exactly once", async () => {
    const { onOpenChange } = openDialog();

    await confirmDeletion();

    expect(await screen.findByText(toastCopy.deleted)).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
