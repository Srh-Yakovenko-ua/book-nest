import type { ReactNode } from "react";

import { onlineManager } from "@tanstack/react-query";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

import messages from "@/messages/uk.json";
import { fireEvent, renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { useClearPreviousUserState } from "../hooks/use-clear-previous-user-state";
import { useAuthStore } from "../model/auth-store";
import { LoginForm } from "./login-form";

const auth = messages.auth;
const fetchMock = vi.fn();

function jsonResponse(status: number, body: object): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function LoginFormInSession() {
  useClearPreviousUserState();
  return <LoginForm />;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === "POST" && url.endsWith("/api/auth/login")) {
      return Promise.resolve(
        jsonResponse(403, { code: "email_not_verified", message: "Email not verified" }),
      );
    }
    if (init?.method === "POST" && url.endsWith("/api/auth/resend-verification")) {
      return Promise.resolve(
        jsonResponse(429, { message: "ThrottlerException: Too Many Requests" }),
      );
    }
    return Promise.reject(new Error(`unexpected fetch: ${url}`));
  });
});

afterEach(() => {
  onlineManager.setOnline(true);
  localStorage.clear();
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("LoginForm", () => {
  it("explains a throttled verification resend inside the login banner", async () => {
    renderWithProviders(<LoginForm />);

    await userEvent.type(screen.getByLabelText(auth.fields.email), "reader@example.com");
    await userEvent.type(screen.getByLabelText(auth.fields.password), "Secret-123");
    await userEvent.click(screen.getByRole("button", { name: auth.login.cta }));
    await userEvent.click(await screen.findByRole("button", { name: auth.resend.cta }));

    expect(
      await within(screen.getByRole("alert")).findByText(auth.errors.tooManyAttempts),
    ).toBeInTheDocument();
  });
});

describe("LoginForm rejection", () => {
  function answerLogin(status: number, body: object) {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(status, body)));
  }

  async function submitCredentials() {
    renderWithProviders(<LoginForm />);
    await userEvent.type(screen.getByLabelText(auth.fields.email), "reader@example.com");
    await userEvent.type(screen.getByLabelText(auth.fields.password), "Secret-123");
    await userEvent.click(screen.getByRole("button", { name: auth.login.cta }));
  }

  it("shows one localized banner for a wrong password", async () => {
    answerLogin(401, { message: "Invalid credentials" });

    await submitCredentials();

    expect(await screen.findByRole("alert")).toHaveTextContent(auth.errors.invalidCredentials);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("never claims the address is taken when the server refuses it", async () => {
    answerLogin(400, { errorsMessages: [{ field: "email", message: "Invalid email" }] });

    await submitCredentials();

    expect(await screen.findByText(auth.errors.emailInvalid)).toBeInTheDocument();
    expect(screen.queryByText(auth.errors.emailTaken)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText(auth.fields.email)).toHaveFocus());
  });

  it("sends one request when the form is submitted twice at once", async () => {
    let answer: () => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = () => resolve(jsonResponse(401, { message: "Invalid credentials" }));
        }),
    );
    renderWithProviders(<LoginForm />);
    await userEvent.type(screen.getByLabelText(auth.fields.email), "reader@example.com");
    await userEvent.type(screen.getByLabelText(auth.fields.password), "Secret-123");
    const form = screen.getByRole("button", { name: auth.login.cta }).closest("form");
    if (form === null) throw new Error("Login form was not rendered");

    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: auth.common.loading })).toBeDisabled(),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    answer();
    expect(await screen.findByRole("alert")).toHaveTextContent(auth.errors.invalidCredentials);
  });
});

describe("LoginForm session notice", () => {
  it("says the session has ended without offering a retry", () => {
    useAuthStore.getState().clearSession("expired");
    renderWithProviders(<LoginForm />);

    const notice = screen.getByRole("status");

    expect(notice).toHaveTextContent(auth.session.expired);
    expect(within(notice).queryByRole("button")).not.toBeInTheDocument();
  });

  it("stays silent for an ordinary signed-out visitor", () => {
    useAuthStore.getState().clearSession();
    renderWithProviders(<LoginForm />);

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("shows the first sign-out while it runs and offers a retry once it fails", async () => {
    useAuthStore.getState().clearSession("signing-out");
    renderWithProviders(<LoginForm />);

    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent(auth.session.signingOut);
    expect(within(notice).queryByRole("button")).not.toBeInTheDocument();

    act(() => useAuthStore.getState().setStatus("sign-out-unconfirmed"));

    expect(notice).toHaveTextContent(auth.session.signOutUnconfirmed);
    expect(within(notice).getByRole("button", { name: auth.session.retrySignOut })).toBeEnabled();
  });

  it("repeats an unconfirmed sign-out and removes the notice once the server confirms", async () => {
    let confirm: () => void = () => undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          confirm = () => resolve(jsonResponse(200, { status: "logged_out" }));
        }),
    );
    useAuthStore.getState().clearSession("sign-out-unconfirmed");
    renderWithProviders(<LoginForm />);
    expect(screen.getByRole("status")).toHaveTextContent(auth.session.signOutUnconfirmed);

    await userEvent.click(screen.getByRole("button", { name: auth.session.retrySignOut }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("status")).toHaveTextContent(auth.session.signingOut);
    expect(
      screen.queryByRole("button", { name: auth.session.retrySignOut }),
    ).not.toBeInTheDocument();
    confirm();

    await waitFor(() => expect(screen.getByRole("status")).toBeEmptyDOMElement());
    expect(screen.getByRole("status")).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/auth/logout"),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("keeps the notice when the repeated sign-out fails again", async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
    useAuthStore.getState().clearSession("sign-out-unconfirmed");
    renderWithProviders(<LoginForm />);

    await userEvent.click(screen.getByRole("button", { name: auth.session.retrySignOut }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("button", { name: auth.session.retrySignOut })).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent(auth.session.signOutUnconfirmed);
  });

  it("fails a repeated sign-out at once offline instead of keeping it for the next reader", async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
    useAuthStore.getState().clearSession("sign-out-unconfirmed");
    const { queryClient } = renderWithProviders(<LoginFormInSession />);
    onlineManager.setOnline(false);

    await userEvent.click(screen.getByRole("button", { name: auth.session.retrySignOut }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("button", { name: auth.session.retrySignOut })).toBeEnabled();
    onlineManager.setOnline(true);
    await act(() => queryClient.resumePausedMutations());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent(auth.session.signOutUnconfirmed);
  });
});
