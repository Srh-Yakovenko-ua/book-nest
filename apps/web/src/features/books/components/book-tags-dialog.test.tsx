import type { ComponentProps } from "react";

import { BOOK_TAGS_MAX } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { BookTagsDialog } from "./book-tags-dialog";

type DialogProps = ComponentProps<typeof BookTagsDialog>;

const BOOK_IDS = [
  "aaaaaaaa-aaaa-4aaa-8aaa-000000000001",
  "aaaaaaaa-aaaa-4aaa-8aaa-000000000002",
  "aaaaaaaa-aaaa-4aaa-8aaa-000000000003",
] as const;
const copy = messages.books.library.tagsDialog;
const classification = messages.books.classification;

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const term = new URL(String(input), "http://localhost").searchParams.get("search") ?? "";
      const items = [{ color: "sage", id: "tag-cozy", name: "cozy" }].filter(({ name }) =>
        name.includes(term),
      );
      return Promise.resolve(
        new Response(
          JSON.stringify({ items, page: 1, pagesCount: 1, pageSize: 20, totalCount: items.length }),
          { headers: { "Content-Type": "application/json" }, status: 200 },
        ),
      );
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BookTagsDialog", () => {
  it("says that books over the limit are skipped", () => {
    renderDialog();

    expect(screen.getByText(/більше 15 тегів, буде пропущено/)).toBeInTheDocument();
    expect(screen.getByText("0/15")).toBeInTheDocument();
  });

  it("does not send the tags while typed text is neither added nor cleared", async () => {
    const { onConfirm } = renderDialog();
    await addCozy();
    await userEvent.type(screen.getByRole("combobox"), "winter");

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    expect(await screen.findByText(classification.tagsUncommitted)).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("adds the typed tag with Enter after the suggestions were closed", async () => {
    renderDialog();
    await userEvent.type(screen.getByRole("combobox"), "winter");
    await screen.findByRole("option", { name: /winter/ });

    await userEvent.keyboard("{ArrowDown}{Escape}");
    await waitFor(() => expect(screen.queryByRole("option")).not.toBeInTheDocument());
    await userEvent.keyboard("{Enter}");

    expect(screen.getByText("1/15")).toBeInTheDocument();
  });

  it("asks before dropping the chosen tags", async () => {
    const { onClose } = renderDialog();
    await addCozy();

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(await screen.findByText(messages.common.discardChanges.title)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes without asking while the typed text is not a tag yet", async () => {
    const { onClose } = renderDialog();
    await userEvent.type(screen.getByRole("combobox"), "winter");

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("blocks a new tag at the cap, says why and still lets one go", async () => {
    renderDialog();
    const input = screen.getByRole("combobox");
    for (const index of Array.from({ length: BOOK_TAGS_MAX }).keys()) {
      await userEvent.type(input, `winter ${index}`);
      await screen.findByRole("option", { name: new RegExp(`winter ${index}`) });
      await userEvent.keyboard("{Enter}");
    }

    expect(screen.getByText(`${BOOK_TAGS_MAX}/${BOOK_TAGS_MAX}`)).toBeInTheDocument();
    expect(screen.getByText(/Досягнуто ліміту: 15/)).toBeInTheDocument();
    expect(input).toHaveAttribute("readonly");

    await userEvent.click(
      screen.getByRole("button", { name: copy.removeTag.replace("{name}", "winter 0") }),
    );

    expect(screen.getByText(`${BOOK_TAGS_MAX - 1}/${BOOK_TAGS_MAX}`)).toBeInTheDocument();
    expect(input).not.toHaveAttribute("readonly");
  }, 20_000);

  it("adds the chosen tags to every selected book and closes", async () => {
    const { onClose, onConfirm } = renderDialog();
    await addCozy();

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith(BOOK_IDS, ["cozy"]);
  });

  it("stays open with the chosen tags when the write is rejected", async () => {
    const { onClose, onConfirm } = renderDialog();
    onConfirm.mockResolvedValue(false);
    await addCozy();

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    expect(onConfirm).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.getByRole("button", { name: copy.confirm })).toBeEnabled());
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("1/15")).toBeInTheDocument();
  });
});

async function addCozy() {
  await userEvent.type(screen.getByRole("combobox"), "cozy");
  const option = await screen.findByRole("option", { name: "cozy" });
  await waitFor(() => expect(option).not.toHaveAttribute("aria-disabled", "true"));
  await userEvent.click(screen.getByRole("option", { name: "cozy" }));
  await userEvent.clear(screen.getByRole("combobox"));
}

function renderDialog() {
  const onClose = vi.fn<DialogProps["onClose"]>();
  const onConfirm = vi.fn<DialogProps["onConfirm"]>().mockResolvedValue(true);
  renderWithProviders(
    <BookTagsDialog
      candidates={{ allIds: BOOK_IDS, loadedIds: BOOK_IDS, unit: "books" }}
      onClose={onClose}
      onConfirm={onConfirm}
    />,
  );
  return { onClose, onConfirm };
}
