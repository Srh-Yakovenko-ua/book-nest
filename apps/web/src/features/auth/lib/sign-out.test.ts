import type { UserView } from "@app/shared";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerAuthBridge, SessionSupersededError } from "@/lib/auth-bridge";
import { authControllerLogin } from "@/shared/api/generated/endpoints/auth/auth";

import { useAuthStore } from "../model/auth-store";
import { runWithAuthCookieLock } from "./auth-cookie-lock";
import { openSession } from "./open-session";
import { followSignOutInAnotherTab, restoreSession } from "./restore-session";
import { readSessionChange } from "./session-change";
import { signOut } from "./sign-out";
import { clearSignOutMarker, placeSignOutMarker, readSignOutMarker } from "./sign-out-marker";
import { singleFlightRefresh } from "./single-flight-refresh";

type Endpoint = "login" | "logout" | "refresh";

const reader: UserView = {
  createdAt: "2026-01-01T00:00:00.000Z",
  dateOfBirth: null,
  email: "reader@book.nest",
  emailVerified: true,
  id: "user-1",
  name: "Reader",
  nickname: null,
  role: "user",
};

const nextReader: UserView = { ...reader, email: "next@book.nest", id: "user-2", name: "Next" };

const answers: Record<Endpoint, () => Promise<Response>> = {
  login: () => Promise.resolve(jsonResponse({ accessToken: "token-next", user: nextReader })),
  logout: () => Promise.resolve(jsonResponse({ status: "logged_out" })),
  refresh: () => Promise.resolve(jsonResponse({ accessToken: "token-silent", user: reader })),
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settleWith) => {
    resolve = settleWith;
  });
  return { promise, resolve };
}

function endpointOf(input: RequestInfo | URL): Endpoint {
  const path = String(input);
  if (path.endsWith("/login")) return "login";
  if (path.endsWith("/logout")) return "logout";
  return "refresh";
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function requestedEndpoints(): Endpoint[] {
  return fetchMock.mock.calls.map(([input]) => endpointOf(input));
}

function signIn() {
  return openSession(() =>
    authControllerLogin({ email: nextReader.email, password: "Secret-pass1", rememberMe: false }),
  );
}

async function signOutWithoutServer() {
  fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await signOut().catch(() => undefined);
}

beforeEach(() => {
  Object.defineProperty(globalThis.navigator, "locks", { configurable: true, value: null });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) => answers[endpointOf(input)]());
  clearSignOutMarker();
  registerAuthBridge({
    getAccessToken: () => useAuthStore.getState().accessToken,
    getGeneration: () => useAuthStore.getState().generation,
    getUserId: () => useAuthStore.getState().user?.id ?? null,
    refresh: singleFlightRefresh,
  });
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  useAuthStore.getState().setSession("token-1", reader);
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearSignOutMarker();
});

describe("signOut", () => {
  it("locks the private session before the server answers and settles once it confirms", async () => {
    const answer = deferred<Response>();
    fetchMock.mockReturnValueOnce(answer.promise);

    const signingOut = signOut();

    expect(useAuthStore.getState()).toMatchObject({
      accessToken: null,
      status: "signing-out",
      user: null,
    });
    expect(readSignOutMarker()).not.toBeNull();

    answer.resolve(jsonResponse({ status: "logged_out" }));
    await signingOut;

    expect(useAuthStore.getState().status).toBe("unauthenticated");
    expect(readSignOutMarker()).toBeNull();
  });

  it.each([
    { answer: () => Promise.reject(new TypeError("Failed to fetch")), failure: "no network" },
    { answer: () => Promise.resolve(jsonResponse({ message: "x" }, 503)), failure: "a 503" },
    { answer: () => Promise.resolve(new Response("<html>")), failure: "an unreadable answer" },
  ])("stays locked and unconfirmed after $failure", async ({ answer }) => {
    fetchMock.mockImplementationOnce(answer);

    await expect(signOut()).rejects.toBeDefined();

    expect(useAuthStore.getState()).toMatchObject({ status: "sign-out-unconfirmed", user: null });
    expect(readSignOutMarker()).not.toBeNull();
  });

  it("does not sign the reader back in after a reload and finishes on retry", async () => {
    await signOutWithoutServer();
    useAuthStore.setState(useAuthStore.getInitialState(), true);

    await restoreSession();

    expect(useAuthStore.getState()).toMatchObject({ status: "sign-out-unconfirmed", user: null });
    expect(requestedEndpoints()).toEqual(["logout"]);

    await signOut();

    expect(requestedEndpoints()).toEqual(["logout", "logout"]);
    expect(useAuthStore.getState().status).toBe("unauthenticated");
    expect(readSignOutMarker()).toBeNull();
  });

  it("keeps offering the retry while the repeated sign-out is pending", async () => {
    await signOutWithoutServer();
    const answer = deferred<Response>();
    fetchMock.mockReturnValueOnce(answer.promise);

    const retry = signOut();

    expect(useAuthStore.getState().status).toBe("sign-out-unconfirmed");
    answer.resolve(jsonResponse({ status: "logged_out" }));
    await retry;
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });
});

describe("signOut and an explicit sign-in", () => {
  it("leaves a new trace of the session change after each of them", async () => {
    await signOut();
    const afterSignOut = readSessionChange();
    await signIn();

    expect(afterSignOut).not.toBeNull();
    expect(readSessionChange()).not.toBe(afterSignOut);
  });

  it("clears the unconfirmed sign-out once the new sign-in succeeds", async () => {
    await signOutWithoutServer();

    await signIn();

    expect(readSignOutMarker()).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({ status: "authenticated", user: nextReader });
  });

  it("keeps the unconfirmed sign-out when the new sign-in is rejected", async () => {
    await signOutWithoutServer();
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "Invalid credentials" }, 401));

    await expect(signIn()).rejects.toMatchObject({ status: 401 });

    expect(readSignOutMarker()).not.toBeNull();
    expect(useAuthStore.getState().status).toBe("sign-out-unconfirmed");
  });

  it("sends the sign-in only after the pending sign-out has settled", async () => {
    const answer = deferred<Response>();
    fetchMock.mockReturnValueOnce(answer.promise);
    const signingOut = signOut();
    const signingIn = signIn();
    await vi.waitFor(() => expect(requestedEndpoints()).toEqual(["logout"]));

    answer.resolve(jsonResponse({ status: "logged_out" }));
    await Promise.all([signingOut, signingIn]);

    expect(requestedEndpoints()).toEqual(["logout", "login"]);
    expect(useAuthStore.getState()).toMatchObject({ status: "authenticated", user: nextReader });
  });

  it("drops a sign-in that answers after a later sign-out was requested", async () => {
    await signOutWithoutServer();
    const answer = deferred<Response>();
    fetchMock.mockReturnValueOnce(answer.promise);
    const signingIn = signIn().catch((error: unknown) => error);
    await vi.waitFor(() => expect(requestedEndpoints()).toEqual(["logout", "login"]));

    const signingOut = signOut();
    answer.resolve(jsonResponse({ accessToken: "token-next", user: nextReader }));

    await expect(signingIn).resolves.toBeInstanceOf(SessionSupersededError);
    await signingOut;
    expect(requestedEndpoints()).toEqual(["logout", "login", "logout"]);
    expect(useAuthStore.getState()).toMatchObject({ status: "unauthenticated", user: null });
  });

  it.each([
    { outcome: "succeeds", status: 200 },
    { outcome: "fails", status: 503 },
  ])("leaves the next reader signed in when an old sign-out $outcome late", async ({ status }) => {
    const answer = deferred<Response>();
    fetchMock.mockReturnValueOnce(answer.promise);
    const oldSignOut = signOut().catch(() => undefined);
    await vi.waitFor(() => expect(requestedEndpoints()).toEqual(["logout"]));
    clearSignOutMarker();
    useAuthStore.getState().setSession("token-next", nextReader);
    const nextSession = useAuthStore.getState();

    answer.resolve(jsonResponse({ status: "logged_out" }, status));
    await oldSignOut;

    expect(useAuthStore.getState()).toBe(nextSession);
  });

  it("never sends a queued sign-out after another tab signed in", async () => {
    const earlierWrite = deferred<undefined>();
    void runWithAuthCookieLock(() => earlierWrite.promise);
    const queuedSignOut = signOut();

    clearSignOutMarker();
    earlierWrite.resolve(undefined);
    await queuedSignOut;

    expect(requestedEndpoints()).toEqual([]);
  });

  it("does not clear the marker of a newer sign-out", async () => {
    const answer = deferred<Response>();
    fetchMock.mockReturnValueOnce(answer.promise);
    const oldSignOut = signOut().catch(() => undefined);
    await vi.waitFor(() => expect(requestedEndpoints()).toEqual(["logout"]));
    const newerMarker = placeSignOutMarker();

    answer.resolve(jsonResponse({ status: "logged_out" }));
    await oldSignOut;

    expect(readSignOutMarker()).toBe(newerMarker);
  });
});

describe("followSignOutInAnotherTab", () => {
  it("ends this tab's session as soon as another tab signs out", () => {
    followSignOutInAnotherTab("started");

    expect(useAuthStore.getState()).toMatchObject({
      accessToken: null,
      status: "sign-out-unconfirmed",
      user: null,
    });
  });

  it("ends this tab's session when it only hears that another tab finished signing out", () => {
    followSignOutInAnotherTab("finished");

    expect(useAuthStore.getState()).toMatchObject({
      accessToken: null,
      status: "unauthenticated",
      user: null,
    });
  });

  it("keeps the generation of a tab that is already signed out", () => {
    followSignOutInAnotherTab("started");
    const { generation } = useAuthStore.getState();

    followSignOutInAnotherTab("finished");

    expect(useAuthStore.getState()).toMatchObject({ generation, status: "unauthenticated" });
  });
});
