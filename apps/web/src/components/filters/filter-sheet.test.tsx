import "@testing-library/jest-dom/vitest";

import type { ReactNode } from "react";

import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { FilterSheet } from "./filter-sheet";

const filters = messages.common.filters;
const DESCRIPTION = "Звузьте список книг за статусом і жанром";

type DeferredSheetOptions = {
  activeCount?: number;
  canApply?: boolean;
  canReset?: boolean;
  children?: ReactNode;
  open?: boolean;
  title?: string;
};

function PopoverHeldOpen() {
  return (
    <Popover open>
      <PopoverTrigger>Мова</PopoverTrigger>
      <PopoverContent aria-label="Вибір мови" onOpenAutoFocus={(event) => event.preventDefault()}>
        Українська
      </PopoverContent>
    </Popover>
  );
}

function renderDeferredSheet({
  activeCount = 0,
  canApply = true,
  canReset = true,
  children = <p>Статус читання</p>,
  open = true,
  title,
}: DeferredSheetOptions = {}) {
  const onApply = vi.fn();
  const onOpenChange = vi.fn();
  const onReset = vi.fn();

  renderWithProviders(
    <FilterSheet
      activeCount={activeCount}
      canApply={canApply}
      canReset={canReset}
      description={DESCRIPTION}
      onApply={onApply}
      onOpenChange={onOpenChange}
      onReset={onReset}
      open={open}
      title={title}
    >
      {children}
    </FilterSheet>,
  );

  return { onApply, onOpenChange, onReset };
}

function renderLiveSheet(children: ReactNode = <p>Статус читання</p>) {
  const onOpenChange = vi.fn();
  const onReset = vi.fn();

  renderWithProviders(
    <FilterSheet
      activeCount={2}
      canReset
      description={DESCRIPTION}
      mode="live"
      onOpenChange={onOpenChange}
      onReset={onReset}
      open
    >
      {children}
    </FilterSheet>,
  );

  return { onOpenChange, onReset };
}

function SheetOwningItsState({ mode = "deferred" }: { mode?: "deferred" | "live" }) {
  const [open, setOpen] = useState(false);
  const shared = {
    activeCount: 0,
    canReset: false,
    description: DESCRIPTION,
    onOpenChange: setOpen,
    onReset: () => undefined,
    open,
  };

  return mode === "live" ? (
    <FilterSheet {...shared} mode="live">
      <p>Статус читання</p>
    </FilterSheet>
  ) : (
    <FilterSheet {...shared} canApply onApply={() => setOpen(false)}>
      <p>Статус читання</p>
    </FilterSheet>
  );
}

function SheetWithChangedDraft({ mode }: { mode: "deferred" | "live" }) {
  const [changed, setChanged] = useState(true);
  const shared = {
    activeCount: changed ? 2 : 0,
    canReset: changed,
    description: DESCRIPTION,
    onOpenChange: () => undefined,
    onReset: () => setChanged(false),
    open: true,
  };

  return mode === "live" ? (
    <FilterSheet {...shared} mode="live">
      <p>Статус читання</p>
    </FilterSheet>
  ) : (
    <FilterSheet {...shared} canApply onApply={() => undefined}>
      <p>Статус читання</p>
    </FilterSheet>
  );
}

describe("FilterSheet trigger", () => {
  it("is a plain button named by the trigger text while no filter is active", () => {
    renderDeferredSheet({ open: false });

    expect(screen.getByRole("button", { name: filters.trigger })).toHaveAttribute("type", "button");
  });

  it("shows no count badge while no filter is active", () => {
    renderDeferredSheet({ open: false });

    expect(
      within(screen.getByRole("button", { name: filters.trigger })).queryByText("0"),
    ).not.toBeInTheDocument();
  });

  it.each([
    [1, "Фільтри, 1 активний"],
    [3, "Фільтри, 3 активні"],
    [5, "Фільтри, 5 активних"],
  ])("names itself with %i active filters as %s", (activeCount, name) => {
    renderDeferredSheet({ activeCount, open: false });

    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  });

  it("shows the active count in a badge hidden from assistive technology", () => {
    renderDeferredSheet({ activeCount: 3, open: false });

    const trigger = screen.getByRole("button", { name: "Фільтри, 3 активні" });

    expect(within(trigger).getByText("3")).toHaveAttribute("aria-hidden", "true");
  });

  it("asks the owner to open the sheet when clicked", async () => {
    const { onOpenChange } = renderDeferredSheet({ open: false });

    await userEvent.click(screen.getByRole("button", { name: filters.trigger }));

    expect(onOpenChange.mock.calls).toEqual([[true]]);
  });

  it("moves focus inside the sheet once it opens", async () => {
    renderWithProviders(<SheetOwningItsState />);

    await userEvent.click(screen.getByRole("button", { name: filters.trigger }));

    const dialog = await screen.findByRole("dialog", { name: filters.title });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: filters.close })).toHaveFocus(),
    );
  });
});

describe("FilterSheet dialog", () => {
  it("is named by the default title and described by the description", () => {
    renderDeferredSheet();

    expect(screen.getByRole("dialog", { name: filters.title })).toHaveAccessibleDescription(
      DESCRIPTION,
    );
  });

  it("is named by a custom title when one is given", () => {
    renderDeferredSheet({ title: "Фільтри нотаток" });

    expect(screen.getByRole("dialog", { name: "Фільтри нотаток" })).toBeInTheDocument();
  });

  it("offers a close button named for the filters", () => {
    renderDeferredSheet();

    expect(
      within(screen.getByRole("dialog", { name: filters.title })).getByRole("button", {
        name: filters.close,
      }),
    ).toBeInTheDocument();
  });
});

describe("FilterSheet deferred mode", () => {
  it("applies the draft without closing the sheet by itself", async () => {
    const { onApply, onOpenChange } = renderDeferredSheet();

    await userEvent.click(screen.getByRole("button", { name: filters.apply }));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("resets without closing the sheet by itself", async () => {
    const { onOpenChange, onReset } = renderDeferredSheet();

    await userEvent.click(screen.getByRole("button", { name: filters.reset }));

    expect(onReset).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("disables Apply and ignores its click while there is nothing to apply", async () => {
    const { onApply } = renderDeferredSheet({ canApply: false });

    const apply = screen.getByRole("button", { name: filters.apply });
    expect(apply).toBeDisabled();

    await userEvent.click(apply);

    expect(onApply).not.toHaveBeenCalled();
  });

  it("disables Reset and ignores its click while there is nothing to reset", async () => {
    const { onReset } = renderDeferredSheet({ canReset: false });

    const reset = screen.getByRole("button", { name: filters.reset });
    expect(reset).toBeDisabled();

    await userEvent.click(reset);

    expect(onReset).not.toHaveBeenCalled();
  });

  it("offers no Done button", () => {
    renderDeferredSheet();

    expect(screen.queryByRole("button", { name: filters.done })).not.toBeInTheDocument();
  });
});

describe("FilterSheet live mode", () => {
  it("offers Reset and Done instead of Apply", () => {
    renderLiveSheet();

    expect(screen.getByRole("button", { name: filters.reset })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: filters.done })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: filters.apply })).not.toBeInTheDocument();
  });

  it("tells that changes apply at once in the dialog description", () => {
    renderLiveSheet();

    const dialog = screen.getByRole("dialog", { name: filters.title });

    expect(dialog).toHaveAccessibleDescription(expect.stringContaining(DESCRIPTION));
    expect(dialog).toHaveAccessibleDescription(expect.stringContaining(filters.liveDescription));
  });

  it("asks the owner to close the sheet on Done", async () => {
    const { onOpenChange } = renderLiveSheet();

    await userEvent.click(screen.getByRole("button", { name: filters.done }));

    expect(onOpenChange.mock.calls).toEqual([[false]]);
  });

  it("resets without closing the sheet by itself", async () => {
    const { onOpenChange, onReset } = renderLiveSheet();

    await userEvent.click(screen.getByRole("button", { name: filters.reset }));

    expect(onReset).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("FilterSheet focus after Reset", () => {
  it("moves focus to Apply once Reset disables itself in deferred mode", async () => {
    renderWithProviders(<SheetWithChangedDraft mode="deferred" />);
    const reset = screen.getByRole("button", { name: filters.reset });

    await userEvent.click(reset);

    expect(reset).toBeDisabled();
    expect(screen.getByRole("button", { name: filters.apply })).toHaveFocus();
  });

  it("moves focus to Done once Reset disables itself in live mode", async () => {
    renderWithProviders(<SheetWithChangedDraft mode="live" />);
    const reset = screen.getByRole("button", { name: filters.reset });

    await userEvent.click(reset);

    expect(reset).toBeDisabled();
    expect(screen.getByRole("button", { name: filters.done })).toHaveFocus();
  });
});

describe("FilterSheet focus after closing", () => {
  it("returns focus to the trigger once Escape closes the sheet", async () => {
    renderWithProviders(<SheetOwningItsState />);
    const trigger = screen.getByRole("button", { name: filters.trigger });

    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: filters.title });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: filters.close })).toHaveFocus(),
    );
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("returns focus to the trigger once Apply closes an unchanged sheet in deferred mode", async () => {
    renderWithProviders(<SheetOwningItsState />);
    const trigger = screen.getByRole("button", { name: filters.trigger });

    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: filters.title });
    await userEvent.click(within(dialog).getByRole("button", { name: filters.apply }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("returns focus to the trigger once Done closes the sheet in live mode", async () => {
    renderWithProviders(<SheetOwningItsState mode="live" />);
    const trigger = screen.getByRole("button", { name: filters.trigger });

    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: filters.title });
    await userEvent.click(within(dialog).getByRole("button", { name: filters.done }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

describe("FilterSheet closing", () => {
  it("asks the owner to close the sheet on Escape", async () => {
    const { onOpenChange } = renderDeferredSheet();

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange.mock.calls).toEqual([[false]]);
  });

  it("asks the owner to close the sheet from the close button", async () => {
    const { onOpenChange } = renderDeferredSheet();

    await userEvent.click(screen.getByRole("button", { name: filters.close }));

    expect(onOpenChange.mock.calls).toEqual([[false]]);
  });

  it("closes a nested popover on Escape and keeps the sheet open", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      <FilterSheet
        activeCount={0}
        canApply
        canReset
        description={DESCRIPTION}
        onApply={vi.fn()}
        onOpenChange={onOpenChange}
        onReset={vi.fn()}
        open
      >
        <Popover>
          <PopoverTrigger>Мова</PopoverTrigger>
          <PopoverContent aria-label="Вибір мови">Українська</PopoverContent>
        </Popover>
      </FilterSheet>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Мова" }));
    expect(await screen.findByRole("dialog", { name: "Вибір мови" })).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Вибір мови" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("dialog", { name: filters.title })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("FilterSheet keeps Tab inside", () => {
  it("moves Tab from Apply to the close button while a nested popover is open", async () => {
    renderDeferredSheet({ canApply: true, children: <PopoverHeldOpen /> });
    expect(await screen.findByText("Українська")).toBeInTheDocument();
    screen.getByRole("button", { name: filters.apply }).focus();

    await userEvent.tab();

    expect(screen.getByRole("button", { name: filters.close })).toHaveFocus();
  });

  it("moves Shift+Tab from the close button to Apply while a nested popover is open", async () => {
    renderDeferredSheet({ canApply: true, children: <PopoverHeldOpen /> });
    expect(await screen.findByText("Українська")).toBeInTheDocument();
    screen.getByRole("button", { name: filters.close }).focus();

    await userEvent.tab({ shift: true });

    expect(screen.getByRole("button", { name: filters.apply })).toHaveFocus();
  });

  it("moves Tab from Done to the close button while a nested popover is open in live mode", async () => {
    renderLiveSheet(<PopoverHeldOpen />);
    expect(await screen.findByText("Українська")).toBeInTheDocument();
    screen.getByRole("button", { name: filters.done }).focus();

    await userEvent.tab();

    expect(screen.getByRole("button", { name: filters.close })).toHaveFocus();
  });

  it("moves Tab from Apply to the close button without a nested popover", async () => {
    renderDeferredSheet({ canApply: true });
    screen.getByRole("button", { name: filters.apply }).focus();

    await userEvent.tab();

    expect(screen.getByRole("button", { name: filters.close })).toHaveFocus();
  });
});
