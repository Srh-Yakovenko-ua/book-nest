import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeCustomListCard } from "@/features/lists/model/lists.fixtures";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { BookListDialog } from "./book-list-dialog";

const copy = messages.books.library.listDialog;
const SAVED_LIST = makeCustomListCard({ id: "list-autumn", name: "Осіннє читання" });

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
  it("does not let a new list be drafted while the books are being saved", async () => {
    let failSaving = () => {};
    const onConfirm = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          failSaving = () => reject(new Error("offline"));
        }),
    );
    renderWithProviders(
      <BookListDialog bookCount={2} onConfirm={onConfirm} onOpenChange={vi.fn()} open />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: messages.books.organization.listsPlaceholder }),
    );
    await userEvent.click(await screen.findByRole("option", { name: SAVED_LIST.name }));
    await userEvent.keyboard("{Escape}");
    const createList = await screen.findByRole("button", { name: copy.createList });
    expect(createList).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(createList).toBeDisabled();

    failSaving();
    await waitFor(() => expect(createList).toBeEnabled());
  });
});
