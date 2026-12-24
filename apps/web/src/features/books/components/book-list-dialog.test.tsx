import type { ComponentProps } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeCustomListCard } from "@/features/lists/model/lists.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { BookListDialog } from "./book-list-dialog";

type DialogProps = ComponentProps<typeof BookListDialog>;

const copy = messages.books.library.listDialog;
const SAVED_LIST = makeCustomListCard({ id: "list-autumn", name: "Осіннє читання" });
const BOOK_IDS = [
  "aaaaaaaa-aaaa-4aaa-8aaa-000000000001",
  "aaaaaaaa-aaaa-4aaa-8aaa-000000000002",
] as const;

async function pickSavedList() {
  await userEvent.click(
    screen.getByRole("button", { name: messages.books.organization.listsPlaceholder }),
  );
  await userEvent.click(await screen.findByRole("option", { name: SAVED_LIST.name }));
  await userEvent.keyboard("{Escape}");
}

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            items: [SAVED_LIST],
            page: 1,
            pagesCount: 1,
            pageSize: 50,
            totalCount: 1,
          }),
          { headers: { "Content-Type": "application/json" }, status: 200 },
        ),
      ),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BookListDialog", () => {
  it("locks list creation while the books are being saved and stays open after a rejection", async () => {
    let finishSaving: (isSaved: boolean) => void = () => undefined;
    const onClose = vi.fn<DialogProps["onClose"]>();
    const onConfirm = vi.fn<DialogProps["onConfirm"]>(
      () =>
        new Promise<boolean>((resolve) => {
          finishSaving = resolve;
        }),
    );
    renderWithProviders(
      <BookListDialog
        candidates={{ allIds: BOOK_IDS, loadedIds: BOOK_IDS, unit: "books" }}
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );
    await pickSavedList();
    const createList = await screen.findByRole("button", { name: copy.createList });
    expect(createList).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    expect(onConfirm).toHaveBeenCalledExactlyOnceWith(BOOK_IDS, {
      listIds: [SAVED_LIST.id],
      newLists: [],
    });
    expect(createList).toBeDisabled();

    finishSaving(false);
    await waitFor(() => expect(createList).toBeEnabled());
    expect(onClose).not.toHaveBeenCalled();
  });
});
