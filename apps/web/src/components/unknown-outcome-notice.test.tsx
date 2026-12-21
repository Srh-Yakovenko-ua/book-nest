import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { UnknownOutcomeNotice, type UnknownOutcomeState } from "./unknown-outcome-notice";

const unresolved = {
  hasCheckFailed: false,
  kind: "unresolved",
  onCheck: vi.fn(),
} as const satisfies UnknownOutcomeState;

describe("UnknownOutcomeNotice focus", () => {
  it("takes the focus that the disabled submit button lost", () => {
    const view = renderWithProviders(<UnknownOutcomeNotice state={null} />);

    view.rerender(<UnknownOutcomeNotice state={unresolved} />);

    expect(screen.getByRole("status")).toHaveFocus();
  });

  it("leaves the focus in the field the reader is typing in", async () => {
    const view = renderWithProviders(
      <>
        <input aria-label="Draft" />
        <UnknownOutcomeNotice state={null} />
      </>,
    );
    await userEvent.type(screen.getByRole("textbox", { name: "Draft" }), "a");

    view.rerender(
      <>
        <input aria-label="Draft" />
        <UnknownOutcomeNotice state={unresolved} />
      </>,
    );

    expect(screen.getByRole("textbox", { name: "Draft" })).toHaveFocus();
  });

  it("keeps the focus when the check button gives way to the checking message", async () => {
    const view = renderWithProviders(<UnknownOutcomeNotice state={unresolved} />);
    await userEvent.click(screen.getByRole("button", { name: messages.common.outcome.check }));

    view.rerender(<UnknownOutcomeNotice state={{ kind: "checking" }} />);

    expect(unresolved.onCheck).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(messages.common.outcome.checking);
  });
});
