import "@testing-library/jest-dom/vitest";
import { act } from "@testing-library/react";
import { PointerEventsCheckLevel, userEvent } from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen, waitFor } from "@/test-utils";

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./sheet";
import { Toaster } from "./sonner";

function renderOpenSheet({
  onInteractOutside,
  onOpenChange,
}: {
  onInteractOutside: (event: Event) => void;
  onOpenChange: (open: boolean) => void;
}) {
  renderWithProviders(
    <>
      <Sheet onOpenChange={onOpenChange} open>
        <SheetContent onInteractOutside={onInteractOutside}>
          <SheetTitle>Фільтри</SheetTitle>
          <SheetDescription>Фільтри бібліотеки</SheetDescription>
        </SheetContent>
      </Sheet>
      <Toaster />
    </>,
  );
}

afterEach(() => {
  toast.dismiss();
});

describe("SheetContent with an action toast", () => {
  it("runs the toast action and stays open when the action is clicked", async () => {
    const onInteractOutside = vi.fn();
    const onOpenChange = vi.fn();
    const restore = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderOpenSheet({ onInteractOutside, onOpenChange });
    await screen.findByRole("dialog", { name: "Фільтри" });

    act(() => {
      toast.success("Книгу видалено", { action: { label: "Відновити книгу", onClick: restore } });
    });
    await user.click(await screen.findByRole("button", { name: "Відновити книгу" }));

    await waitFor(() => expect(restore).toHaveBeenCalledTimes(1));
    expect(onInteractOutside).toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Фільтри" })).toBeInTheDocument();
  });

  it("still closes on a pointer down outside both the sheet and the toaster", async () => {
    const onInteractOutside = vi.fn();
    const onOpenChange = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderOpenSheet({ onInteractOutside, onOpenChange });
    await screen.findByRole("dialog");

    await user.click(document.body);

    expect(onInteractOutside).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
