import type { OwnershipStatus } from "@app/shared";
import type { ComponentProps } from "react";

import { createTranslator } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { BulkOwnershipStatusDialog } from "./bulk-ownership-status-dialog";

type DialogProps = ComponentProps<typeof BulkOwnershipStatusDialog>;

const dialogText = messages.books.library.ownershipDialog;
const translateDialog = createTranslator({
  locale: "uk",
  messages,
  namespace: "books.library.ownershipDialog",
});

const MIXED_SELECTION: readonly OwnershipStatus[] = [
  "none",
  "want_to_buy",
  "owned",
  "in_transit",
  "lent_to_someone",
  "borrowed_from_someone",
];

const onConfirm = vi.fn<DialogProps["onConfirm"]>();
const onOpenChange = vi.fn<DialogProps["onOpenChange"]>();

function bulkDialog(sourceStatuses: DialogProps["sourceStatuses"]) {
  return (
    <BulkOwnershipStatusDialog
      bookCount={sourceStatuses?.length ?? 3}
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open
      sourceStatuses={sourceStatuses}
    />
  );
}

function confirmButton() {
  return screen.getByRole("button", { name: dialogText.confirm });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("BulkOwnershipStatusDialog", () => {
  it("offers only the wishlist, owned and removal targets", () => {
    renderWithProviders(bulkDialog(MIXED_SELECTION));

    const group = screen.getByRole("radiogroup", { name: dialogText.title });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((radio) => radio.textContent),
    ).toEqual([
      dialogText.targets.want_to_buy,
      dialogText.targets.owned,
      dialogText.targets.removeMixed,
    ]);
  });

  it("counts the books that will change and names why each skipped book stays", async () => {
    renderWithProviders(bulkDialog(MIXED_SELECTION));

    await userEvent.click(screen.getByRole("radio", { name: dialogText.targets.want_to_buy }));

    expect(
      screen.getByText(translateDialog("eligible", { eligible: 1, total: 6 })),
    ).toBeInTheDocument();
    expect(screen.getByText(translateDialog("skippedSame", { count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(translateDialog("skippedLoan", { count: 2 }))).toBeInTheDocument();
    expect(screen.getByText(translateDialog("skippedTransit", { count: 1 }))).toBeInTheDocument();
    expect(
      screen.getByText(translateDialog("skippedTransition", { count: 1 })),
    ).toBeInTheDocument();
  });

  it("confirms the chosen target once and closes", async () => {
    onConfirm.mockResolvedValue(undefined);
    renderWithProviders(bulkDialog(MIXED_SELECTION));

    expect(confirmButton()).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: dialogText.targets.owned }));
    await userEvent.click(confirmButton());

    expect(onConfirm).toHaveBeenCalledExactlyOnceWith("owned");
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false));
  });

  it.each([
    { label: dialogText.targets.removeOwned, sources: ["owned", "none"] },
    { label: dialogText.targets.removeWishlist, sources: ["want_to_buy", "none"] },
    { label: dialogText.targets.removeMixed, sources: ["owned", "want_to_buy"] },
  ] satisfies { label: string; sources: OwnershipStatus[] }[])(
    "names the removal $label after what the selection holds",
    ({ label, sources }) => {
      renderWithProviders(bulkDialog(sources));

      expect(screen.getByRole("radio", { name: label })).toBeInTheDocument();
    },
  );

  it("blocks a selection where no book can change in bulk", () => {
    renderWithProviders(bulkDialog(["in_transit", "lent_to_someone"]));

    expect(screen.getByRole("alert")).toHaveTextContent(dialogText.blocked);
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(confirmButton()).toBeDisabled();
  });
});
