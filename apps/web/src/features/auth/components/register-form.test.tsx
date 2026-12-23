import type { ReactNode } from "react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { RegisterForm } from "./register-form";

const auth = messages.auth;
const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) =>
    Promise.reject(new Error(`unexpected fetch: ${String(input)}`)),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("RegisterForm", () => {
  it("names a taken email under its field and focuses it", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ errorsMessages: [{ field: "email", message: "Email is taken" }] }),
          { headers: { "Content-Type": "application/json" }, status: 400 },
        ),
      ),
    );
    renderWithProviders(<RegisterForm />);
    await userEvent.type(screen.getByLabelText(new RegExp(auth.fields.name)), "Reader");
    await userEvent.type(
      screen.getByLabelText(new RegExp(auth.fields.email)),
      "reader@example.com",
    );
    await userEvent.type(screen.getByLabelText(/^Пароль/), "Secret-123");
    await userEvent.type(
      screen.getByLabelText(new RegExp(auth.fields.confirmPassword)),
      "Secret-123",
    );
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: auth.register.cta }));

    expect(await screen.findByText(auth.errors.emailTaken)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(new RegExp(auth.fields.email))).toHaveFocus());
  });

  it("keeps the terms consent sentence in one inline run inside the label", () => {
    renderWithProviders(<RegisterForm />);

    const termsLink = screen.getByRole("link", { name: "умови використання" });
    const privacyLink = screen.getByRole("link", { name: "політику конфіденційності" });
    const sentence = termsLink.parentElement;

    expect(privacyLink.parentElement).toBe(sentence);
    expect(sentence?.tagName).not.toBe("LABEL");
    expect(sentence?.textContent).toBe("Я приймаю умови використання та політику конфіденційності");
  });
});
