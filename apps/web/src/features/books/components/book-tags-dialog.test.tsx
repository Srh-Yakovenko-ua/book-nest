import "@testing-library/jest-dom/vitest";
import { BOOK_TAGS_MAX, TAG_ERROR_CODES } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/http-client";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { BookTagsDialog } from "./book-tags-dialog";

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
    const { onOpenChange } = renderDialog();
    await addCozy();

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(await screen.findByText(messages.common.discardChanges.title)).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes without asking while the typed text is not a tag yet", async () => {
    const { onOpenChange } = renderDialog();
    await userEvent.type(screen.getByRole("combobox"), "winter");

    await userEvent.click(screen.getByRole("button", { name: messages.common.form.cancel }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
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

  it("explains a limit rejection and keeps the chosen tags", async () => {
    const { onConfirm, onOpenChange } = renderDialog();
    onConfirm.mockRejectedValue(
      new ApiError(400, "HTTP 400", [
        { code: TAG_ERROR_CODES.bookTagLimitExceeded, field: "tags", message: "limit" },
      ]),
    );
    await addCozy();

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/Досягнуто ліміту: 15/),
    );
    expect(onConfirm).toHaveBeenCalledWith(["cozy"]);
    expect(onOpenChange).not.toHaveBeenCalled();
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
  const onConfirm = vi.fn<(tags: string[]) => Promise<void>>().mockResolvedValue(undefined);
  const onOpenChange = vi.fn<(open: boolean) => void>();
  renderWithProviders(
    <BookTagsDialog bookCount={3} onConfirm={onConfirm} onOpenChange={onOpenChange} open />,
  );
  return { onConfirm, onOpenChange };
}
