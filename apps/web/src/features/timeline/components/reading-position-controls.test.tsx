import "@testing-library/jest-dom/vitest";

import type { ComponentProps } from "react";

import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import type { TimelineBulkRevealControl } from "./reading-position-controls";

import { ReadingPositionControls } from "./reading-position-controls";

type ControlsProps = ComponentProps<typeof ReadingPositionControls>;

const BULK = messages.timeline.bulkReveal;
const CANCEL = messages.common.confirmation.cancel;
const RECAP = messages.timeline.recap;
const SCOPE = "Флешбеки";

function BulkRevealHost({ onRestore }: { onRestore: () => void }) {
  const [isActive, setIsActive] = useState(false);
  const bulk: TimelineBulkRevealControl = isActive
    ? {
        kind: "active",
        onRestore: () => {
          onRestore();
          setIsActive(false);
        },
        scopeLabel: SCOPE,
      }
    : { kind: "available", onConfirm: () => setIsActive(true), scopeLabel: SCOPE };
  return <ReadingPositionControls bulk={bulk} recap={null} />;
}

async function openConfirmation() {
  await userEvent.click(screen.getByRole("button", { name: BULK.action }));
  return screen.findByRole("alertdialog", { name: BULK.title });
}

function renderControls(overrides: Partial<ControlsProps> = {}) {
  const props: ControlsProps = {
    bulk: { kind: "available", onConfirm: vi.fn(), scopeLabel: SCOPE },
    recap: { isActive: false, onChange: vi.fn() },
    ...overrides,
  };
  return { ...renderWithProviders(<ReadingPositionControls {...props} />), props };
}

describe("ReadingPositionControls recap", () => {
  it("offers the recap and the bulk reveal when the position is known", () => {
    renderControls();

    expect(screen.getByRole("button", { name: RECAP })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: BULK.action })).toBeEnabled();
  });

  it("toggles the recap filter on activation", async () => {
    const onChange = vi.fn();
    renderControls({ recap: { isActive: false, onChange } });

    await userEvent.click(screen.getByRole("button", { name: RECAP }));

    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("reflects the active recap state through aria-pressed", () => {
    renderControls({ recap: { isActive: true, onChange: vi.fn() } });

    expect(screen.getByRole("button", { name: RECAP })).toHaveAttribute("aria-pressed", "true");
  });

  it("drops the recap while the reading position is unknown and keeps the bulk reveal", () => {
    renderControls({ recap: null });

    expect(screen.queryByRole("button", { name: RECAP })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: BULK.action })).toBeInTheDocument();
  });
});

describe("ReadingPositionControls bulk reveal", () => {
  it("asks to confirm a bulk reveal and names the scope it covers", async () => {
    renderControls();

    const dialog = await openConfirmation();

    expect(
      within(dialog).getByText(BULK.description.replace("{scope}", SCOPE)),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: BULK.confirm })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: CANCEL })).toBeInTheDocument();
  });

  it("reveals nothing on cancel and returns focus to the bulk entry", async () => {
    const onConfirm = vi.fn();
    renderControls({ bulk: { kind: "available", onConfirm, scopeLabel: SCOPE } });

    const dialog = await openConfirmation();
    await userEvent.click(within(dialog).getByRole("button", { name: CANCEL }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(onConfirm).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole("button", { name: BULK.action })).toHaveFocus());
  });

  it("reveals the scope once the reader confirms", async () => {
    const onConfirm = vi.fn();
    renderControls({ bulk: { kind: "available", onConfirm, scopeLabel: SCOPE } });

    const dialog = await openConfirmation();
    await userEvent.click(within(dialog).getByRole("button", { name: BULK.confirm }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("states the active bulk reveal and offers to hide the spoilers again", () => {
    renderControls({ bulk: { kind: "active", onRestore: vi.fn(), scopeLabel: SCOPE } });

    expect(screen.getByText(BULK.active)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: BULK.restore })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: BULK.action })).not.toBeInTheDocument();
  });

  it("hides the spoilers again and moves focus back to the bulk entry", async () => {
    const onRestore = vi.fn();
    renderWithProviders(<BulkRevealHost onRestore={onRestore} />);

    const dialog = await openConfirmation();
    await userEvent.click(within(dialog).getByRole("button", { name: BULK.confirm }));
    await userEvent.click(await screen.findByRole("button", { name: BULK.restore }));

    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(BULK.active)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: BULK.action })).toHaveFocus();
  });

  it("disables the bulk entry while the selected line is not resolved", () => {
    renderControls({ bulk: { kind: "unavailable" } });

    expect(screen.getByRole("button", { name: BULK.action })).toBeDisabled();
  });
});
