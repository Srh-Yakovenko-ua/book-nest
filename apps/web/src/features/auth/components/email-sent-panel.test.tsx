import type { ReactNode } from "react";

import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { EmailSentPanel } from "./email-sent-panel";

const forgot = messages.auth.forgot;
const resend = messages.auth.resend;

function showPanel({
  errorText,
  onResend = () => Promise.resolve(null),
}: { errorText?: string; onResend?: () => Promise<null | number> } = {}) {
  renderWithProviders(
    <EmailSentPanel
      cooldownSeconds={0}
      errorText={errorText}
      hint={forgot.sentHint}
      lead="reader@example.com"
      onResend={onResend}
      resendPending={false}
      title={forgot.sentTitle}
    />,
  );
}

describe("EmailSentPanel resend", () => {
  it("restarts the countdown with the cooldown the server answered", async () => {
    showPanel({ onResend: () => Promise.resolve(90) });

    await userEvent.click(screen.getByRole("button", { name: resend.again }));

    expect(
      await screen.findByRole("button", { name: resend.againIn.replace("{seconds}", "90") }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("starts no countdown when the server refused to resend", async () => {
    showPanel({ errorText: messages.auth.errors.tooManyAttempts });

    await userEvent.click(screen.getByRole("button", { name: resend.again }));

    expect(screen.getByRole("alert")).toHaveTextContent(messages.auth.errors.tooManyAttempts);
    expect(screen.getByRole("button", { name: resend.again })).not.toHaveAttribute("aria-disabled");
  });
});

describe("EmailSentPanel illustration", () => {
  it("shows the email-sent art", () => {
    showPanel();

    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining("email-sent.png"),
    );
  });

  it("places the email-sent art above the heading", () => {
    showPanel();

    const heading = screen.getByRole("heading", { name: forgot.sentTitle });
    expect(screen.getByRole("presentation").compareDocumentPosition(heading)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });
});
