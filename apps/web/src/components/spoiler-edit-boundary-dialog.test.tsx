import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { SpoilerEditBoundaryDialog } from "./spoiler-edit-boundary-dialog";

const copy = {
  cancel: messages.common.confirmation.cancel,
  confirm: messages.common.spoiler.editBoundary.confirm,
  description: messages.common.spoiler.editBoundary.description,
  menu: "Record actions",
  openEditor: "Edit",
  title: messages.common.spoiler.editBoundary.title,
};

function BoundaryHarness({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button ref={menuRef} type="button">
        {copy.menu}
      </button>
      <button onClick={() => setOpen(true)} type="button">
        {copy.openEditor}
      </button>
      <SpoilerEditBoundaryDialog
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          menuRef.current?.focus();
        }}
        onConfirm={onConfirm}
        onOpenChange={setOpen}
        open={open}
      />
    </>
  );
}

describe("SpoilerEditBoundaryDialog", () => {
  it("asks before the editor opens with the W59 title, W60 description and W61 action", async () => {
    renderWithProviders(<BoundaryHarness onConfirm={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: copy.openEditor }));

    const dialog = await screen.findByRole("alertdialog", { name: copy.title });
    expect(dialog).toHaveAccessibleDescription(copy.description);
    expect(screen.getByRole("button", { name: copy.confirm })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.cancel })).toBeInTheDocument();
  });

  it("calls through on Confirm and closes", async () => {
    const onConfirm = vi.fn();
    renderWithProviders(<BoundaryHarness onConfirm={onConfirm} />);

    await userEvent.click(screen.getByRole("button", { name: copy.openEditor }));
    await userEvent.click(await screen.findByRole("button", { name: copy.confirm }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("sends nothing on Cancel and hands focus back to the caller's target", async () => {
    const onConfirm = vi.fn();
    renderWithProviders(<BoundaryHarness onConfirm={onConfirm} />);

    await userEvent.click(screen.getByRole("button", { name: copy.openEditor }));
    await userEvent.click(await screen.findByRole("button", { name: copy.cancel }));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.menu })).toHaveFocus();
  });

  it("sends nothing on Escape", async () => {
    const onConfirm = vi.fn();
    renderWithProviders(<BoundaryHarness onConfirm={onConfirm} />);

    await userEvent.click(screen.getByRole("button", { name: copy.openEditor }));
    await screen.findByRole("alertdialog", { name: copy.title });
    await userEvent.keyboard("{Escape}");

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
