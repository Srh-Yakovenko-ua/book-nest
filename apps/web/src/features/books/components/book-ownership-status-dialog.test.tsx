import type { ComponentProps } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { BookOwnershipStatusDialog } from "./book-ownership-status-dialog";

type DialogProps = ComponentProps<typeof BookOwnershipStatusDialog>;

const dialogText = messages.books.library.ownershipDialog;
const statusLabels = messages.books.ownershipStatus.options;
const loanStatuses = ["borrowed_from_someone", "lent_to_someone"] as const;

const onConfirm = vi.fn<DialogProps["onConfirm"]>();
const onOpenChange = vi.fn<DialogProps["onOpenChange"]>();

function confirmButton() {
  return screen.getByRole("button", { name: dialogText.confirm });
}

function holdConfirmPending() {
  const pending = { finish: (): void => undefined };
  onConfirm.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        pending.finish = () => resolve();
      }),
  );
  return pending;
}

function ownershipDialog(props: Partial<DialogProps> = {}) {
  return (
    <BookOwnershipStatusDialog
      bookCount={1}
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open
      {...props}
    />
  );
}

beforeEach(() => {
  onConfirm.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("BookOwnershipStatusDialog", () => {
  describe("for several books", () => {
    it("offers only the four non-loan statuses", () => {
      renderWithProviders(ownershipDialog({ bookCount: 3 }));

      const group = screen.getByRole("radiogroup", { name: dialogText.title });
      expect(within(group).getAllByRole("radio")).toHaveLength(4);
      expect(within(group).getByRole("radio", { name: statusLabels.none })).toBeInTheDocument();
      expect(
        within(group).getByRole("radio", { name: statusLabels.want_to_buy }),
      ).toBeInTheDocument();
      expect(
        within(group).getByRole("radio", { name: statusLabels.in_transit }),
      ).toBeInTheDocument();
      expect(within(group).getByRole("radio", { name: statusLabels.owned })).toBeInTheDocument();
      expect(
        screen.queryByRole("radio", { name: statusLabels.borrowed_from_someone }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("radio", { name: statusLabels.lent_to_someone }),
      ).not.toBeInTheDocument();
    });

    it("preselects owned and allows confirming it", () => {
      renderWithProviders(ownershipDialog({ bookCount: 3 }));

      expect(screen.getByRole("radio", { checked: true })).toHaveAccessibleName(statusLabels.owned);
      expect(confirmButton()).toBeEnabled();
    });

    it("applies owned and closes", async () => {
      renderWithProviders(ownershipDialog({ bookCount: 3 }));

      await userEvent.click(confirmButton());

      expect(onConfirm).toHaveBeenCalledExactlyOnceWith("owned");
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false));
    });
  });

  describe("for a single book on loan", () => {
    it.each(loanStatuses)("shows the loan lock instead of statuses when %s", (status) => {
      renderWithProviders(ownershipDialog({ defaultValue: status }));

      expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
      expect(screen.queryByRole("radio")).not.toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: dialogText.title })).toHaveAccessibleDescription(
        expect.stringContaining(dialogText.loanLocked),
      );
    });

    it.each(loanStatuses)("never confirms when %s", async (status) => {
      renderWithProviders(ownershipDialog({ defaultValue: status }));

      expect(confirmButton()).toBeDisabled();
      await userEvent.click(confirmButton());

      expect(onConfirm).not.toHaveBeenCalled();
    });

    it.each(loanStatuses)("closes on cancel when %s", async (status) => {
      renderWithProviders(ownershipDialog({ defaultValue: status }));

      await userEvent.click(screen.getByRole("button", { name: dialogText.cancel }));

      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    });
  });

  describe("for a single book with a changeable status", () => {
    it("checks the current status and keeps confirm disabled", () => {
      renderWithProviders(ownershipDialog({ defaultValue: "want_to_buy" }));

      expect(screen.getByRole("radio", { name: statusLabels.want_to_buy })).toBeChecked();
      expect(confirmButton()).toBeDisabled();
    });

    it("applies a different status", async () => {
      renderWithProviders(ownershipDialog({ defaultValue: "want_to_buy" }));

      await userEvent.click(screen.getByRole("radio", { name: statusLabels.owned }));
      expect(confirmButton()).toBeEnabled();
      await userEvent.click(confirmButton());

      expect(onConfirm).toHaveBeenCalledExactlyOnceWith("owned");
    });

    it("disables confirm again when the current status is reselected", async () => {
      renderWithProviders(ownershipDialog({ defaultValue: "want_to_buy" }));

      await userEvent.click(screen.getByRole("radio", { name: statusLabels.owned }));
      await userEvent.click(screen.getByRole("radio", { name: statusLabels.want_to_buy }));

      expect(confirmButton()).toBeDisabled();
    });
  });

  describe("when reopened for another book", () => {
    it("shows the loan lock after a selection made for the previous book", async () => {
      const view = renderWithProviders(ownershipDialog({ defaultValue: "owned" }));
      await userEvent.click(screen.getByRole("radio", { name: statusLabels.none }));

      view.rerender(ownershipDialog({ defaultValue: "owned", open: false }));
      view.rerender(ownershipDialog({ defaultValue: "lent_to_someone" }));

      expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
      expect(screen.queryByRole("radio")).not.toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: dialogText.title })).toHaveAccessibleDescription(
        expect.stringContaining(dialogText.loanLocked),
      );
      expect(confirmButton()).toBeDisabled();
    });

    it("checks the next book's status after a locked book", async () => {
      const view = renderWithProviders(ownershipDialog({ defaultValue: "owned" }));
      await userEvent.click(screen.getByRole("radio", { name: statusLabels.none }));

      view.rerender(ownershipDialog({ defaultValue: "owned", open: false }));
      view.rerender(ownershipDialog({ defaultValue: "lent_to_someone" }));
      view.rerender(ownershipDialog({ defaultValue: "lent_to_someone", open: false }));
      view.rerender(ownershipDialog({ defaultValue: "in_transit" }));

      expect(screen.getByRole("radio", { checked: true })).toHaveAccessibleName(
        statusLabels.in_transit,
      );
      expect(confirmButton()).toBeDisabled();
    });
  });

  describe("while the change is pending", () => {
    it("disables both actions and stays open", async () => {
      holdConfirmPending();
      renderWithProviders(ownershipDialog({ bookCount: 3 }));

      await userEvent.click(confirmButton());

      expect(confirmButton()).toBeDisabled();
      expect(screen.getByRole("button", { name: dialogText.cancel })).toBeDisabled();
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("closes once the change resolves", async () => {
      const pending = holdConfirmPending();
      renderWithProviders(ownershipDialog({ bookCount: 3 }));
      await userEvent.click(confirmButton());

      expect(onOpenChange).not.toHaveBeenCalled();
      pending.finish();

      await waitFor(() => expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false));
    });
  });
});
