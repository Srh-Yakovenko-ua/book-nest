import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useMaintenanceStore } from "@/features/maintenance";
import { registerAuthBridge, SessionSupersededError } from "@/lib/auth-bridge";
import { ApiError, request, RequestTimeoutError } from "@/lib/http-client";

async function captureError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

const fetchMock = vi.fn();

const session = { generation: 1, userId: "user-a" };

function deferred<T>() {
  let reject: (reason: unknown) => void = () => undefined;
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settleWith, failWith) => {
    reject = failWith;
    resolve = settleWith;
  });
  return { promise, reject, resolve };
}

function hangUntilAborted(_url: string, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () =>
      reject(new DOMException("The operation was aborted", "AbortError")),
    );
  });
}

function registerSession(refresh: () => Promise<string> = () => Promise.resolve("new")) {
  session.generation = 1;
  session.userId = "user-a";
  registerAuthBridge({
    getAccessToken: () => "access-token",
    getGeneration: () => session.generation,
    getUserId: () => session.userId,
    refresh,
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("request error parsing", () => {
  beforeEach(() => {
    registerAuthBridge({
      getAccessToken: () => null,
      getGeneration: () => 0,
      getUserId: () => null,
      refresh: () => Promise.reject(new Error("no refresh")),
    });
  });

  it("maps field errors to fieldErrors", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ errorsMessages: [{ field: "email", message: "taken" }] }, 400),
    );

    const error = await captureError(request("/api/profile"));

    expect(error.status).toBe(400);
    expect(error.fieldErrors).toEqual([{ field: "email", message: "taken" }]);
    expect(error.code).toBeUndefined();
  });

  it("maps general error body to message and code", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { code: "email_not_verified", message: "Email is not verified", requestId: "req-1" },
        403,
      ),
    );

    const error = await captureError(request("/api/profile"));

    expect(error.status).toBe(403);
    expect(error.message).toBe("Email is not verified");
    expect(error.code).toBe("email_not_verified");
    expect(error.requestId).toBe("req-1");
  });

  it("keeps the request id of a field error body", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { errorsMessages: [{ field: "email", message: "taken" }], requestId: "req-2" },
        400,
      ),
    );

    const error = await captureError(request("/api/profile"));

    expect(error.fieldErrors).toEqual([{ field: "email", message: "taken" }]);
    expect(error.requestId).toBe("req-2");
  });
});

describe("request bearer attach", () => {
  it("adds Authorization header when a token is present", async () => {
    registerAuthBridge({
      getAccessToken: () => "token-123",
      getGeneration: () => 0,
      getUserId: () => null,
      refresh: () => Promise.reject(new Error("no refresh")),
    });
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));

    await request("/api/profile");

    const [, init] = fetchMock.mock.lastCall as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer token-123");
    expect(init.credentials).toBe("include");
  });
});

describe("request success bodies", () => {
  it("resolves undefined for a 202 with an empty body", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 202 }));

    await expect(request("/api/notifications/test", { method: "POST" })).resolves.toBeUndefined();
  });

  it("resolves undefined for a 204", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(request("/api/books/1", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("resolves the parsed JSON body of a 200", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: "book-1", title: "Dune" }));

    await expect(request("/api/books/book-1")).resolves.toEqual({ id: "book-1", title: "Dune" });
  });

  it("resolves undefined when the request retried after a refresh answers 202 with an empty body", async () => {
    registerAuthBridge({
      getAccessToken: () => "old",
      getGeneration: () => 0,
      getUserId: () => "user-a",
      refresh: () => Promise.resolve("new"),
    });
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401))
      .mockResolvedValueOnce(new Response(null, { status: 202 }));

    const body = await request("/api/notifications/test", { method: "POST" });

    expect(body).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("request refresh-on-401 single-flight", () => {
  it("routes concurrent 401s through one shared refresh and retries each request", async () => {
    let token = "old";
    const rotateToken = vi.fn(() => {
      token = "new";
      return Promise.resolve(token);
    });
    let inFlight: null | Promise<string> = null;
    const refresh = (): Promise<string> => {
      inFlight ??= rotateToken().finally(() => {
        inFlight = null;
      });
      return inFlight;
    };
    registerAuthBridge({
      getAccessToken: () => token,
      getGeneration: () => 0,
      getUserId: () => "user-a",
      refresh,
    });

    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (headers.Authorization === "Bearer new")
        return Promise.resolve(jsonResponse({ ok: true }));
      return Promise.resolve(jsonResponse({ message: "expired" }, 401));
    });

    const [a, b] = await Promise.all([
      request<{ ok: boolean }>("/api/profile"),
      request<{ ok: boolean }>("/api/books"),
    ]);

    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(rotateToken).toHaveBeenCalledTimes(1);
  });

  it("propagates the original 401 without a second refresh when the refresh fails", async () => {
    const refresh = vi.fn(() => Promise.reject(new ApiError(503, "refresh unavailable")));
    registerAuthBridge({
      getAccessToken: () => "old",
      getGeneration: () => 0,
      getUserId: () => null,
      refresh,
    });

    fetchMock.mockResolvedValue(jsonResponse({ message: "expired" }, 401));

    const error = await captureError(request("/api/profile"));

    expect(error.status).toBe(401);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not refresh for auth endpoints", async () => {
    const refresh = vi.fn(() => Promise.resolve("new"));
    registerAuthBridge({
      getAccessToken: () => "old",
      getGeneration: () => 0,
      getUserId: () => null,
      refresh,
    });

    fetchMock.mockResolvedValue(jsonResponse({ message: "bad credentials" }, 401));

    await request("/api/auth/login", { method: "POST" }).catch(() => {});

    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("request refresh-on-401 user guard", () => {
  it("does not resend a request after the refresh switched to another user", async () => {
    let userId = "user-a";
    const refresh = vi.fn(() => {
      userId = "user-b";
      return Promise.resolve("new");
    });
    registerAuthBridge({
      getAccessToken: () => "old",
      getGeneration: () => 0,
      getUserId: () => userId,
      refresh,
    });
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401))
      .mockResolvedValue(jsonResponse({ ok: true }));

    await expect(request("/api/profile")).rejects.toBeInstanceOf(SessionSupersededError);

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not resend when another request already switched the session before this one's refresh", async () => {
    let userId = "user-a";
    registerAuthBridge({
      getAccessToken: () => "old",
      getGeneration: () => 0,
      getUserId: () => userId,
      refresh: () => Promise.resolve("new"),
    });
    fetchMock
      .mockImplementationOnce(() => {
        userId = "user-b";
        return Promise.resolve(jsonResponse({ message: "expired" }, 401));
      })
      .mockResolvedValue(jsonResponse({ ok: true }));

    await expect(request("/api/profile")).rejects.toBeInstanceOf(SessionSupersededError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("resends after a refresh for the same user", async () => {
    registerAuthBridge({
      getAccessToken: () => "old",
      getGeneration: () => 0,
      getUserId: () => "user-a",
      refresh: () => Promise.resolve("new"),
    });
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401))
      .mockResolvedValueOnce(jsonResponse({ name: "second" }));

    const body = await request<{ name: string }>("/api/profile");

    expect(body).toEqual({ name: "second" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("resends after a refresh when no user was signed in yet", async () => {
    let userId: null | string = null;
    registerAuthBridge({
      getAccessToken: () => "old",
      getGeneration: () => 0,
      getUserId: () => userId,
      refresh: () => {
        userId = "user-a";
        return Promise.resolve("new");
      },
    });
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401))
      .mockResolvedValueOnce(jsonResponse({ name: "second" }));

    const body = await request<{ name: string }>("/api/profile");

    expect(body).toEqual({ name: "second" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("maintenance detection", () => {
  beforeEach(() => {
    useMaintenanceStore.getState().end();
  });

  it("flags maintenance when a 503 carries the x-maintenance header", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ code: "MAINTENANCE", message: "updating" }), {
        headers: { "Content-Type": "application/json", "x-maintenance": "1" },
        status: 503,
      }),
    );

    const error = await captureError(request("/api/books"));

    expect(error.status).toBe(503);
    expect(useMaintenanceStore.getState().active).toBe(true);
  });

  it("leaves a bare 503 as an ordinary error so upload backpressure still surfaces", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: "SERVER_BUSY", message: "Server is busy, please retry" }, 503),
    );

    const error = await captureError(request("/api/media"));

    expect(error.code).toBe("SERVER_BUSY");
    expect(useMaintenanceStore.getState().active).toBe(false);
  });
});

describe("request session scope", () => {
  beforeEach(() => {
    useMaintenanceStore.getState().end();
    registerSession();
  });

  it.each([
    { answer: () => jsonResponse({ name: "private" }), outcome: "a success" },
    { answer: () => jsonResponse({ message: "boom" }, 500), outcome: "a server error" },
    { answer: () => jsonResponse({ message: "expired" }, 401), outcome: "a 401" },
  ])("rejects $outcome that arrives after the same reader signed in again", async ({ answer }) => {
    const response = deferred<Response>();
    fetchMock.mockReturnValueOnce(response.promise);
    const outcome = request("/api/profile").catch((error: unknown) => error);

    session.generation = 2;
    response.resolve(answer());

    await expect(outcome).resolves.toBeInstanceOf(SessionSupersededError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("hides a network failure of the previous session", async () => {
    const response = deferred<Response>();
    fetchMock.mockReturnValueOnce(response.promise);
    const outcome = request("/api/profile").catch((error: unknown) => error);

    session.generation = 2;
    response.reject(new TypeError("Failed to fetch"));

    await expect(outcome).resolves.toBeInstanceOf(SessionSupersededError);
  });

  it("does not replay a request when the session ended during its refresh", async () => {
    const refresh = deferred<string>();
    registerSession(() => refresh.promise);
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "expired" }, 401));
    const outcome = request("/api/books", { method: "POST" }).catch((error: unknown) => error);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    session.generation = 2;
    refresh.resolve("new");

    await expect(outcome).resolves.toBeInstanceOf(SessionSupersededError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not report maintenance for a request of the previous session", async () => {
    const response = deferred<Response>();
    fetchMock.mockReturnValueOnce(response.promise);
    const outcome = request("/api/books").catch((error: unknown) => error);

    session.generation = 2;
    response.resolve(new Response("{}", { headers: { "x-maintenance": "1" }, status: 503 }));

    await expect(outcome).resolves.toBeInstanceOf(SessionSupersededError);
    expect(useMaintenanceStore.getState().active).toBe(false);
  });

  it("does not refresh for a rejected sign-out", async () => {
    const refresh = vi.fn(() => Promise.resolve("new"));
    registerSession(refresh);
    fetchMock.mockResolvedValueOnce(jsonResponse({ message: "no session" }, 401));

    const error = await captureError(request("/api/auth/logout", { method: "POST" }));

    expect(error.status).toBe(401);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("request deadlines", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    registerSession();
    fetchMock.mockImplementation(hangUntilAborted);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    { init: undefined, kind: "a read", seconds: 30 },
    { init: { method: "PATCH" }, kind: "a JSON mutation", seconds: 60 },
    { init: { body: new FormData(), method: "POST" }, kind: "an upload", seconds: 120 },
  ])("gives $kind $seconds seconds", async ({ init, seconds }) => {
    const settled = vi.fn();
    const outcome = request("/api/books", init).catch((error: unknown) => {
      settled();
      return error;
    });

    await vi.advanceTimersByTimeAsync((seconds - 1) * 1000);
    expect(settled).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    await expect(outcome).resolves.toBeInstanceOf(RequestTimeoutError);
  });

  it.each(["login", "logout", "refresh", "verify-email"])(
    "never cuts off %s while it can still write the session cookie",
    async (endpoint) => {
      const settled = vi.fn();
      void request(`/api/auth/${endpoint}`, { method: "POST" }).then(settled, settled);

      await vi.advanceTimersByTimeAsync(600_000);

      expect(settled).not.toHaveBeenCalled();
    },
  );

  it("passes a caller cancellation on as an abort, not a timeout", async () => {
    const controller = new AbortController();
    const outcome = request("/api/books", { signal: controller.signal }).catch(
      (error: unknown) => error,
    );

    controller.abort();

    await expect(outcome).resolves.toMatchObject({ name: "AbortError" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("leaves no timer behind once the response is read", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));

    await request("/api/books");

    expect(vi.getTimerCount()).toBe(0);
  });
});
