import "@testing-library/jest-dom/vitest";
import { act } from "@testing-library/react";
import { PointerEventsCheckLevel, userEvent } from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen, waitFor, within } from "@/test-utils";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";
import { Toaster } from "./sonner";

function renderOpenDialog({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  renderWithProviders(
    <>
      <Dialog onOpenChange={onOpenChange} open>
        <DialogContent>
          <DialogTitle>Керування лініями</DialogTitle>
          <DialogDescription>Лінії таймлайну</DialogDescription>
        </DialogContent>
      </Dialog>
      <Toaster />
    </>,
  );
}

afterEach(() => {
  toast.dismiss();
});

describe("DialogContent with an action toast", () => {
  it("runs the toast action and stays open when the action is clicked", async () => {
    const onOpenChange = vi.fn();
    const restore = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderOpenDialog({ onOpenChange });
    await screen.findByRole("dialog", { name: "Керування лініями" });

    act(() => {
      toast.success("Лінію видалено", { action: { label: "Відновити лінію", onClick: restore } });
    });
    await user.click(await screen.findByRole("button", { name: "Відновити лінію" }));

    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Керування лініями" })).toBeInTheDocument();
  });

  it("lets the toaster receive pointer events while a modal dialog blocks the page", async () => {
    renderOpenDialog({ onOpenChange: vi.fn() });
    await screen.findByRole("dialog");

    act(() => {
      toast.success("Лінію видалено");
    });
    await screen.findByText("Лінію видалено");

    const notifications = screen.getByRole("region", { hidden: true, name: /Notifications/ });
    expect(within(notifications).getByRole("list", { hidden: true })).toHaveClass(
      "pointer-events-auto",
    );
  });

  it("still closes on a pointer down outside both the dialog and the toaster", async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderOpenDialog({ onOpenChange });
    await screen.findByRole("dialog");

    await user.click(document.body);

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
