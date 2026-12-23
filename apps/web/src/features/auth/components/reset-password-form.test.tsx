import type { ReactNode } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { ResetPasswordForm } from "./reset-password-form";

const auth = messages.auth;
const fetchMock = vi.fn();

function answerReset(status: number, body: object) {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        headers: { "Content-Type": "application/json" },
        status,
      }),
    ),
  );
}

async function submitNewPassword() {
  renderWithProviders(<ResetPasswordForm token="reset-token" />);
  await userEvent.type(screen.getByLabelText(auth.fields.newPassword), "Secret-123");
  await userEvent.type(screen.getByLabelText(auth.fields.confirmPassword), "Secret-123");
  await userEvent.click(screen.getByRole("button", { name: auth.reset.cta }));
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("ResetPasswordForm", () => {
  it("explains a server failure and keeps the form", async () => {
    answerReset(500, { message: "Internal server error" });

    await submitNewPassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(auth.errors.serviceUnavailable);
    expect(screen.getByRole("button", { name: auth.reset.cta })).toBeEnabled();
  });

  it("offers a new link when the server rejects the token", async () => {
    answerReset(400, { message: "Invalid or expired token" });

    await submitNewPassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(auth.errors.invalidToken);
    expect(screen.getByRole("link", { name: auth.reset.requestNewLink })).toBeInTheDocument();
  });
});
