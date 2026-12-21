import type { Nullable } from "@app/shared";

import { milliseconds } from "date-fns";
import { z } from "zod";

import { reportMaintenance } from "@/features/maintenance/model/maintenance-store";
import {
  assertCurrentSession,
  captureSession,
  getAuthBridge,
  type SessionScope,
} from "@/lib/auth-bridge";
import { env } from "@/lib/env";

const MAINTENANCE = {
  header: "x-maintenance",
  status: 503,
} as const;

const REQUEST_TIMEOUT_MS = {
  heavy: milliseconds({ minutes: 2 }),
  mutation: milliseconds({ minutes: 1 }),
  read: milliseconds({ seconds: 30 }),
} as const;

const fieldErrorSchema = z.object({
  code: z.string().optional(),
  field: z.string(),
  message: z.string(),
  meta: z.record(z.string(), z.string()).optional(),
});

const apiErrorBodySchema = z.object({
  errorsMessages: z.array(fieldErrorSchema),
  requestId: z.string().optional(),
});

const generalErrorBodySchema = z.object({
  code: z.string().optional(),
  details: z.record(z.string(), z.unknown()).optional(),
  message: z.string(),
  requestId: z.string().optional(),
});

export type FieldError = z.infer<typeof fieldErrorSchema>;

export type RequestOptions = RequestInit;

type Exchange = { body: string; response: Response };

type RequestTarget = { init?: RequestOptions; path: string };

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fieldErrors?: FieldError[],
    public code?: string,
    public details?: Record<string, unknown>,
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class RequestTimeoutError extends Error {
  constructor() {
    super("The request took too long");
    this.name = "RequestTimeoutError";
  }
}

const AUTH_COOKIE_WRITER_PATHS = [
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/refresh",
  "/api/auth/verify-email",
];

const NON_REFRESHABLE_PATHS = [
  ...AUTH_COOKIE_WRITER_PATHS,
  "/api/auth/registration",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/resend-verification",
  "/api/auth/nickname-available",
];

export async function request<T>(path: string, init?: RequestOptions): Promise<T> {
  const scope = captureSession();
  const first = await exchange({ init, path, scope });
  if (first.response.ok) return parseSuccessBody<T>(first.body);

  const rejection = toApiError(first);
  if (isMaintenanceResponse(first.response)) {
    reportMaintenance();
    throw rejection;
  }

  if (!canAttemptRefresh(first.response.status, path)) throw rejection;
  if (!(await renewAccessToken(scope))) throw rejection;

  const second = await exchange({ init, path, scope });
  if (!second.response.ok) throw toApiError(second);
  return parseSuccessBody<T>(second.body);
}

function buildRequest({ init, path }: RequestTarget): { init: RequestInit; url: string } {
  const jsonContentType: Record<string, string> =
    init?.body instanceof FormData ? {} : { "Content-Type": "application/json" };

  const accessToken = getAuthBridge()?.getAccessToken() ?? null;

  return {
    init: {
      ...init,
      credentials: "include",
      headers: {
        ...jsonContentType,
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...init?.headers,
      },
    },
    url: `${env.NEXT_PUBLIC_API_BASE_URL}${path}`,
  };
}

function canAttemptRefresh(status: number, path: string): boolean {
  if (status !== 401) return false;
  if (NON_REFRESHABLE_PATHS.some((p) => path.startsWith(p))) return false;
  return getAuthBridge() !== null;
}

async function exchange({
  init,
  path,
  scope,
}: RequestTarget & { scope: SessionScope }): Promise<Exchange> {
  const deadline = openDeadline({
    callerSignal: init?.signal ?? null,
    timeoutMs: requestTimeoutMs({ init, path }),
  });

  try {
    const { init: requestInit, url } = buildRequest({ init, path });
    const response = await fetch(url, { ...requestInit, signal: deadline.signal });
    const body = await readBody(response);
    assertCurrentSession(scope);
    return { body, response };
  } catch (error) {
    assertCurrentSession(scope);
    throw deadline.hasExpired() ? new RequestTimeoutError() : error;
  } finally {
    deadline.close();
  }
}

function isMaintenanceResponse(res: Response): boolean {
  if (res.status !== MAINTENANCE.status) return false;
  return res.headers.get(MAINTENANCE.header) !== null;
}

function openDeadline({
  callerSignal,
  timeoutMs,
}: {
  callerSignal: Nullable<AbortSignal>;
  timeoutMs: Nullable<number>;
}) {
  const controller = new AbortController();
  let expired = false;

  const relayCallerAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted === true) relayCallerAbort();
  callerSignal?.addEventListener("abort", relayCallerAbort, { once: true });

  const timer =
    timeoutMs === null
      ? null
      : setTimeout(() => {
          expired = !controller.signal.aborted;
          controller.abort();
        }, timeoutMs);

  return {
    close: () => {
      if (timer !== null) clearTimeout(timer);
      callerSignal?.removeEventListener("abort", relayCallerAbort);
    },
    hasExpired: () => expired,
    signal: controller.signal,
  };
}

function parseSuccessBody<T>(body: string): T {
  if (body.trim() === "") return undefined as T;
  return JSON.parse(body) as T;
}

function readBody(response: Response): Promise<string> {
  if (response.ok) return response.text();
  return response.text().catch(() => response.statusText);
}

async function renewAccessToken(scope: SessionScope): Promise<boolean> {
  const bridge = getAuthBridge();
  if (bridge === null) return false;

  const isRenewed = await bridge.refresh().then(
    () => true,
    () => false,
  );
  assertCurrentSession(scope);
  return isRenewed;
}

function requestTimeoutMs({ init, path }: RequestTarget): Nullable<number> {
  if (AUTH_COOKIE_WRITER_PATHS.some((writer) => path.startsWith(writer))) return null;
  if (init?.body instanceof FormData) return REQUEST_TIMEOUT_MS.heavy;
  const method = (init?.method ?? "GET").toUpperCase();
  return method === "GET" ? REQUEST_TIMEOUT_MS.read : REQUEST_TIMEOUT_MS.mutation;
}

function toApiError({ body: text, response }: Exchange): ApiError {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new ApiError(response.status, text || `HTTP ${response.status}`);
  }

  const fieldErrors = apiErrorBodySchema.safeParse(body);
  if (fieldErrors.success) {
    return new ApiError(
      response.status,
      `HTTP ${response.status}`,
      fieldErrors.data.errorsMessages,
      undefined,
      undefined,
      fieldErrors.data.requestId,
    );
  }

  const general = generalErrorBodySchema.safeParse(body);
  if (general.success) {
    return new ApiError(
      response.status,
      general.data.message,
      undefined,
      general.data.code,
      general.data.details,
      general.data.requestId,
    );
  }

  return new ApiError(response.status, text || `HTTP ${response.status}`);
}
