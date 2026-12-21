import type { UserView } from "@app/shared";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerAuthBridge, SessionSupersededError } from "@/lib/auth-bridge";

import { useAuthStore } from "../model/auth-store";
import { runWithAuthCookieLock } from "./auth-cookie-lock";
import { clearSignOutMarker, placeSignOutMarker } from "./sign-out-marker";
import { singleFlightRefresh } from "./single-flight-refresh";

const user: UserView = {
  createdAt: "2026-01-01T00:00:00.000Z",
  dateOfBirth: null,
  email: "reader@book.nest",
  emailVerified: true,
  id: "user-1",
  name: "Reader",
  nickname: null,
  role: "user",
};

const otherUser: UserView = { ...user, email: "other@book.nest", id: "user-2", name: "Other" };

const fetchMock = vi.fn();

const locksStub = {
  request: vi.fn((_name: string, callback: () => Promise<unknown>) => callback()),
};

function authResponse(accessToken: string, owner: UserView = user): Response {
  return jsonResponse({ accessToken, user: owner }, 200);
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settleWith) => {
    resolve = settleWith;
  });
  return { promise, resolve };
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function stubLocks(value: null | typeof locksStub) {
  Object.defineProperty(globalThis.navigator, "locks", { configurable: true, value });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  locksStub.request.mockClear();
  clearSignOutMarker();
  stubLocks(locksStub);
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  registerAuthBridge({
    getAccessToken: () => useAuthStore.getState().accessToken,
    getGeneration: () => useAuthStore.getState().generation,
    getUserId: () => useAuthStore.getState().user?.id ?? null,
    refresh: singleFlightRefresh,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearSignOutMarker();
  stubLocks(null);
});

describe("singleFlightRefresh", () => {
  it("collapses concurrent calls into one refresh under the shared cookie lock", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(authResponse("token-1")));

    const tokens = await Promise.all([singleFlightRefresh(), singleFlightRefresh()]);

    expect(tokens).toEqual(["token-1", "token-1"]);
    expect(locksStub.request).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/auth/refresh"),
      expect.objectContaining({ method: "POST" }),
    );
    expect(useAuthStore.getState()).toMatchObject({
      accessToken: "token-1",
      status: "authenticated",
      user,
    });
  });

  it("runs a fresh refresh after the previous one succeeds", async () => {
    fetchMock
      .mockResolvedValueOnce(authResponse("token-1"))
      .mockResolvedValueOnce(authResponse("token-2"));

    const first = await singleFlightRefresh();
    const second = await singleFlightRefresh();

    expect(first).toBe("token-1");
    expect(second).toBe("token-2");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("renews the token without starting a new session", async () => {
    useAuthStore.getState().setSession("token-1", user);
    const { generation } = useAuthStore.getState();
    fetchMock.mockResolvedValueOnce(authResponse("token-2"));

    await singleFlightRefresh();

    expect(useAuthStore.getState()).toMatchObject({ accessToken: "token-2", generation });
  });

  it("rejects on failure and lets a later call refresh again", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("network down"))
      .mockResolvedValueOnce(authResponse("token-2"));

    await expect(singleFlightRefresh()).rejects.toThrow("network down");
    const recovered = await singleFlightRefresh();

    expect(recovered).toBe("token-2");
    expect(useAuthStore.getState().status).toBe("authenticated");
  });
});

describe("singleFlightRefresh failures", () => {
  it.each([
    { answer: () => Promise.reject(new TypeError("Failed to fetch")), failure: "no network" },
    { answer: () => Promise.resolve(jsonResponse({ message: "x" }, 403)), failure: "a 403" },
    { answer: () => Promise.resolve(jsonResponse({ message: "x" }, 408)), failure: "a 408" },
    { answer: () => Promise.resolve(jsonResponse({ message: "x" }, 429)), failure: "a 429" },
    { answer: () => Promise.resolve(jsonResponse({ message: "x" }, 503)), failure: "a 503" },
    { answer: () => Promise.resolve(new Response("<html>")), failure: "an unreadable answer" },
  ])("keeps the reader signed in after $failure", async ({ answer }) => {
    useAuthStore.getState().setSession("token-1", user);
    const { generation } = useAuthStore.getState();
    fetchMock.mockImplementationOnce(answer);

    await expect(singleFlightRefresh()).rejects.toBeDefined();

    expect(useAuthStore.getState()).toMatchObject({ generation, status: "recovering", user });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("waits for a retry when the first check of a page load hits a 503", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "x" }, 503));

    await expect(singleFlightRefresh()).rejects.toMatchObject({ status: 503 });

    expect(useAuthStore.getState()).toMatchObject({ status: "recovering", user: null });
  });

  it("ends the session after a confirmed 401", async () => {
    useAuthStore.getState().setSession("token-1", user);
    const { generation } = useAuthStore.getState();
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "revoked" }, 401));

    await expect(singleFlightRefresh()).rejects.toBeDefined();

    expect(useAuthStore.getState()).toMatchObject({
      accessToken: null,
      generation: generation + 1,
      status: "expired",
      user: null,
    });
  });

  it("does not announce an expired session to a visitor who had none", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "Missing refresh token" }, 401));

    await expect(singleFlightRefresh()).rejects.toMatchObject({ status: 401 });

    expect(useAuthStore.getState()).toMatchObject({ generation: 0, status: "unauthenticated" });
  });

  it("ends the session instead of adopting another reader's identity", async () => {
    useAuthStore.getState().setSession("token-1", user);
    fetchMock.mockResolvedValueOnce(authResponse("token-2", otherUser));

    await expect(singleFlightRefresh()).rejects.toBeInstanceOf(SessionSupersededError);

    expect(useAuthStore.getState()).toMatchObject({
      accessToken: null,
      status: "expired",
      user: null,
    });
  });
});

describe("singleFlightRefresh across sessions", () => {
  it("skips a queued refresh when the reader signed out while it waited", async () => {
    stubLocks(null);
    useAuthStore.getState().setSession("token-1", user);
    const earlierWrite = deferred<undefined>();
    void runWithAuthCookieLock(() => earlierWrite.promise);
    const refresh = singleFlightRefresh().catch((error: unknown) => error);

    useAuthStore.getState().clearSession();
    earlierWrite.resolve(undefined);

    await expect(refresh).resolves.toBeInstanceOf(SessionSupersededError);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe("unauthenticated");
  });

  it.each([
    { answer: () => authResponse("token-old"), outcome: "succeeds" },
    { answer: () => jsonResponse({ message: "revoked" }, 401), outcome: "is refused" },
    { answer: () => jsonResponse({ message: "x" }, 503), outcome: "fails" },
  ])("leaves the next reader alone when an old refresh $outcome late", async ({ answer }) => {
    useAuthStore.getState().setSession("token-1", user);
    const oldAnswer = deferred<Response>();
    fetchMock.mockReturnValueOnce(oldAnswer.promise);
    const oldRefresh = singleFlightRefresh().catch((error: unknown) => error);
    useAuthStore.getState().setSession("token-b", otherUser);
    const nextSession = useAuthStore.getState();

    oldAnswer.resolve(answer());

    await expect(oldRefresh).resolves.toBeInstanceOf(SessionSupersededError);
    expect(useAuthStore.getState()).toBe(nextSession);
  });

  it("does not hand the refresh of an ended session to the next one", async () => {
    useAuthStore.getState().setSession("token-1", user);
    const oldAnswer = deferred<Response>();
    fetchMock.mockReturnValueOnce(oldAnswer.promise);
    const oldRefresh = singleFlightRefresh().catch((error: unknown) => error);
    useAuthStore.getState().setSession("token-2", user);
    fetchMock.mockResolvedValueOnce(authResponse("token-3"));

    const renewed = await singleFlightRefresh();
    oldAnswer.resolve(authResponse("token-old"));

    expect(renewed).toBe("token-3");
    await expect(oldRefresh).resolves.toBeInstanceOf(SessionSupersededError);
    expect(useAuthStore.getState().accessToken).toBe("token-3");
  });

  it("never refreshes while a sign-out is not confirmed", async () => {
    useAuthStore.getState().setSession("token-1", user);
    placeSignOutMarker();

    await expect(singleFlightRefresh()).rejects.toBeInstanceOf(SessionSupersededError);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(useAuthStore.getState()).toMatchObject({ status: "sign-out-unconfirmed", user: null });
  });
});
