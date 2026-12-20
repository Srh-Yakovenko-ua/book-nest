import type { ComponentProps } from "react";

import { act } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href, ...rest }: ComponentProps<"a"> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { type ConfirmationPhase, DestructiveConfirmation } from "./destructive-confirmation";

const copy = {
  blockReason: "Dune is on loan to Olena.",
  cancel: messages.common.confirmation.cancel,
  close: messages.common.close,
  confirm: "Delete Dune",
  description: "Dune moves to the trash.",
  pending: "Deleting Dune",
  rejection: "Dune changed in another tab.",
  title: "Delete Dune?",
};

type HarnessProps = {
  description?: string;
  onConfirm?: () => Promise<void>;
  onOpenChange?: (open: boolean) => void;
  phase?: ConfirmationPhase;
};

function confirmation({
  description = copy.description,
  onConfirm = () => Promise.resolve(),
  onOpenChange = vi.fn(),
  phase,
}: HarnessProps = {}) {
  return (
    <DestructiveConfirmation
      confirmLabel={copy.confirm}
      description={description}
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open
      pendingLabel={copy.pending}
      phase={phase}
      title={copy.title}
    />
  );
}

function neverSettles(): Promise<void> {
  return new Promise<void>(() => undefined);
}

describe("DestructiveConfirmation", () => {
  it("puts the initial focus on Cancel, not on the destructive action", async () => {
    renderWithProviders(confirmation());

    await waitFor(() => expect(screen.getByRole("button", { name: copy.cancel })).toHaveFocus());
    expect(screen.getByRole("button", { name: copy.confirm })).not.toHaveFocus();
  });

  it("calls onConfirm once when the action is double clicked", async () => {
    const onConfirm = vi.fn(neverSettles);
    renderWithProviders(confirmation({ onConfirm }));

    await userEvent.dblClick(screen.getByRole("button", { name: copy.confirm }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("locks itself once the action is clicked, before the owner reports pending", async () => {
    renderWithProviders(confirmation({ onConfirm: neverSettles }));

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    expect(screen.getByRole("button", { name: copy.cancel })).toBeDisabled();
    expect(screen.getByRole("button", { name: copy.pending })).toBeDisabled();
  });

  it("disables Cancel and shows the busy label while pending", () => {
    renderWithProviders(confirmation({ phase: { kind: "pending" } }));

    expect(screen.getByRole("button", { name: copy.cancel })).toBeDisabled();
    expect(screen.getByRole("button", { name: copy.pending })).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("button", { name: copy.confirm })).not.toBeInTheDocument();
  });

  it("ignores Escape while pending", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(confirmation({ onOpenChange, phase: { kind: "pending" } }));

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog", { name: copy.title })).toBeInTheDocument();
  });

  it("closes on Escape when nothing is in flight", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(confirmation({ onOpenChange }));

    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows a known rejection inline and keeps the dialog open", () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      confirmation({ onOpenChange, phase: { kind: "error", message: copy.rejection } }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(copy.rejection);
    expect(screen.getByRole("alertdialog", { name: copy.title })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("lets the user retry after a known rejection", async () => {
    const onConfirm = vi.fn(() => Promise.resolve());
    const view = renderWithProviders(confirmation({ onConfirm }));

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));
    view.rerender(confirmation({ onConfirm, phase: { kind: "error", message: copy.rejection } }));
    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));

    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it("unlocks Cancel but keeps the action disabled while reconciling", async () => {
    const onConfirm = vi.fn(neverSettles);
    const onOpenChange = vi.fn();
    const view = renderWithProviders(confirmation({ onConfirm, onOpenChange }));

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));
    view.rerender(confirmation({ onConfirm, onOpenChange, phase: { kind: "reconciling" } }));

    expect(screen.getByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.confirm })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: copy.cancel }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("offers no destructive action when blocked and focuses Close", async () => {
    renderWithProviders(confirmation({ phase: { kind: "blocked" } }));

    await waitFor(() => expect(screen.getByRole("button", { name: copy.close })).toHaveFocus());
    expect(screen.queryByRole("button", { name: copy.confirm })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.cancel })).not.toBeInTheDocument();
  });

  it("announces the block reason and focuses Close when a submit ends blocked", async () => {
    const submit: { settle: () => void } = { settle: () => undefined };
    const onConfirm = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          submit.settle = () => resolve();
        }),
    );
    const view = renderWithProviders(confirmation({ onConfirm }));

    await userEvent.click(screen.getByRole("button", { name: copy.confirm }));
    view.rerender(confirmation({ onConfirm, phase: { kind: "pending" } }));
    view.rerender(
      confirmation({ description: copy.blockReason, onConfirm, phase: { kind: "blocked" } }),
    );
    await act(async () => submit.settle());

    expect(await screen.findByRole("alert")).toHaveTextContent(copy.blockReason);
    await waitFor(() => expect(screen.getByRole("button", { name: copy.close })).toHaveFocus());
  });

  it("raises no alert when the dialog opens already blocked", async () => {
    renderWithProviders(confirmation({ phase: { kind: "blocked" } }));

    await waitFor(() => expect(screen.getByRole("button", { name: copy.close })).toHaveFocus());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("runs the blocked resolver action", async () => {
    const onSelect = vi.fn();
    renderWithProviders(
      confirmation({ phase: { kind: "blocked", resolver: { label: "End the loan", onSelect } } }),
    );

    await userEvent.click(screen.getByRole("button", { name: "End the loan" }));

    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("links to the blocked resolver and closes the dialog on the way", async () => {
    const onOpenChange = vi.fn();
    renderWithProviders(
      confirmation({
        onOpenChange,
        phase: { kind: "blocked", resolver: { href: "/loans", label: "Open loans" } },
      }),
    );

    const link = screen.getByRole("link", { name: "Open loans" });
    expect(link).toHaveAttribute("href", "/loans");
    await userEvent.click(link);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("keeps the action disabled while the preview loads", () => {
    renderWithProviders(confirmation({ phase: { kind: "preview-loading" } }));

    expect(screen.getByText(messages.common.confirmation.previewLoading)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.confirm })).toBeDisabled();
  });

  it("keeps the action disabled after a preview failure", () => {
    renderWithProviders(
      confirmation({ phase: { kind: "preview-error", onRetryPreview: vi.fn() } }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(messages.common.confirmation.previewError);
    expect(screen.getByRole("button", { name: copy.confirm })).toBeDisabled();
  });

  it("retries the preview from the preview failure", async () => {
    const onRetryPreview = vi.fn();
    const onConfirm = vi.fn(() => Promise.resolve());
    renderWithProviders(
      confirmation({ onConfirm, phase: { kind: "preview-error", onRetryPreview } }),
    );

    await userEvent.click(
      screen.getByRole("button", { name: messages.common.confirmation.retryPreview }),
    );

    expect(onRetryPreview).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
