import type { BulkStatusPreviewItem } from "@app/shared";
import type { ComponentProps } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { BulkOwnershipStatusDialog } from "./bulk-ownership-status-dialog";

type DialogProps = ComponentProps<typeof BulkOwnershipStatusDialog>;

const dialogText = messages.books.library.ownershipDialog;
const formText = messages.common.bulkSelection.form;
const bulkText = messages.books.library.bulk;

const PREVIEW_PATH = "/api/books/bulk/status-preview";
const BOOK = {
  already: "aaaaaaaa-aaaa-4aaa-8aaa-000000000002",
  borrowed: "aaaaaaaa-aaaa-4aaa-8aaa-000000000004",
  gone: "aaaaaaaa-aaaa-4aaa-8aaa-000000000006",
  lent: "aaaaaaaa-aaaa-4aaa-8aaa-000000000003",
  ordered: "aaaaaaaa-aaaa-4aaa-8aaa-000000000005",
  ready: "aaaaaaaa-aaaa-4aaa-8aaa-000000000001",
} as const;
const MIXED_PREVIEW: BulkStatusPreviewItem[] = [
  { bookId: BOOK.ready, impacts: [], status: "ready" },
  { bookId: BOOK.already, status: "already" },
  { bookId: BOOK.lent, detailCode: "active_loan", status: "blocked" },
  { bookId: BOOK.borrowed, detailCode: "active_loan", status: "blocked" },
  { bookId: BOOK.ordered, detailCode: "active_order", status: "blocked" },
  { bookId: BOOK.gone, status: "unavailable" },
];

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
const onClose = vi.fn<DialogProps["onClose"]>();
const onConfirm = vi.fn<DialogProps["onConfirm"]>();

let respondToPreview: () => Response;

function applyButton() {
  return screen.getByRole("button", { name: dialogText.confirm });
}

async function chooseOwned() {
  await userEvent.click(screen.getByRole("radio", { name: dialogText.targets.owned }));
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function openDialog(items: BulkStatusPreviewItem[]) {
  const bookIds = items.map(({ bookId }) => bookId);
  respondToPreview = () => jsonResponse({ items });
  renderWithProviders(
    <BulkOwnershipStatusDialog
      candidates={{ allIds: bookIds, loadedIds: bookIds, unit: "books" }}
      onClose={onClose}
      onConfirm={onConfirm}
    />,
  );
}

beforeEach(() => {
  onConfirm.mockResolvedValue(true);
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) =>
    String(input).includes(PREVIEW_PATH)
      ? Promise.resolve(respondToPreview())
      : Promise.reject(new Error(`unexpected fetch: ${String(input)}`)),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("BulkOwnershipStatusDialog", () => {
  it("offers the wishlist, owned and removal targets with none of them chosen", () => {
    openDialog(MIXED_PREVIEW);

    const targets = within(screen.getByRole("radiogroup", { name: dialogText.title })).getAllByRole(
      "radio",
    );
    expect(targets.map((radio) => radio.textContent)).toEqual([
      "Хочу купити",
      "Додати до своїх",
      "Прибрати з володіння / бажаних",
    ]);
    for (const radio of targets) expect(radio).not.toBeChecked();
    expect(applyButton()).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("counts the books that will change and names why each blocked book stays", async () => {
    openDialog(MIXED_PREVIEW);

    await chooseOwned();

    expect(await screen.findByText("Буде змінено: 1 із 6")).toBeInTheDocument();
    expect(screen.getByText("Уже мають потрібний стан: 1")).toBeInTheDocument();
    expect(screen.getByText("Недоступно для дії: 3")).toBeInTheDocument();
    expect(screen.getByText("Недоступно: 1")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      `${bulkText.reasons.active_loan}2`,
      `${bulkText.reasons.active_order}1`,
    ]);
  });

  it("confirms the chosen target with the books the preview left out and closes", async () => {
    openDialog(MIXED_PREVIEW);
    await chooseOwned();
    await waitFor(() => expect(applyButton()).toBeEnabled());

    await userEvent.click(applyButton());

    expect(onConfirm).toHaveBeenCalledExactlyOnceWith(
      MIXED_PREVIEW.map(({ bookId }) => bookId),
      {
        excluded: [
          { id: BOOK.already, outcome: "already", proof: "response" },
          { id: BOOK.lent, outcome: "skipped", proof: "response", reason: "active_loan" },
          { id: BOOK.borrowed, outcome: "skipped", proof: "response", reason: "active_loan" },
          { id: BOOK.ordered, outcome: "skipped", proof: "response", reason: "active_order" },
          { id: BOOK.gone, outcome: "unavailable", proof: "response" },
        ],
        target: "owned",
      },
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("offers only Close when every book already has the status", async () => {
    openDialog([
      { bookId: BOOK.ready, status: "already" },
      { bookId: BOOK.already, status: "already" },
    ]);

    await chooseOwned();

    expect(await screen.findByText(bulkText.allAlready)).toBeInTheDocument();
    expect(applyButton()).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: messages.common.form.cancel }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByText(messages.common.close));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("blocks Apply when no selected book can change", async () => {
    openDialog([
      { bookId: BOOK.lent, detailCode: "active_loan", status: "blocked" },
      { bookId: BOOK.gone, status: "unavailable" },
    ]);

    await chooseOwned();

    expect(await screen.findByText(bulkText.noEligible)).toBeInTheDocument();
    expect(applyButton()).toBeDisabled();
  });

  it("keeps Apply disabled while the preview fails and enables it after a retry", async () => {
    openDialog([{ bookId: BOOK.ready, impacts: [], status: "ready" }]);
    const respondReady = respondToPreview;
    respondToPreview = () => jsonResponse({ message: "boom" }, 500);

    await chooseOwned();

    expect(await screen.findByRole("alert")).toHaveTextContent(formText.rejected);
    expect(applyButton()).toBeDisabled();

    respondToPreview = respondReady;
    await userEvent.click(screen.getByRole("button", { name: formText.retryPreview }));

    await waitFor(() => expect(applyButton()).toBeEnabled());
  });

  it("stays open when the write is rejected", async () => {
    onConfirm.mockResolvedValue(false);
    openDialog([{ bookId: BOOK.ready, impacts: [], status: "ready" }]);
    await chooseOwned();
    await waitFor(() => expect(applyButton()).toBeEnabled());

    await userEvent.click(applyButton());

    expect(onConfirm).toHaveBeenCalledOnce();
    await waitFor(() => expect(applyButton()).toBeEnabled());
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: dialogText.targets.owned })).toBeChecked();
  });
});
