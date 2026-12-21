import type { Nullable } from "@app/shared";

export type SessionScope = Readonly<{ generation: number; userId: Nullable<string> }>;

type AuthBridge = {
  getAccessToken: () => Nullable<string>;
  getGeneration: () => number;
  getUserId: () => Nullable<string>;
  refresh: () => Promise<string>;
};

const UNBRIDGED_SCOPE = { generation: 0, userId: null } as const satisfies SessionScope;

export class SessionSupersededError extends Error {
  constructor() {
    super("The session that started this work has ended");
    this.name = "SessionSupersededError";
  }
}

let bridge: Nullable<AuthBridge> = null;

export function assertCurrentSession(scope: SessionScope): void {
  if (!isCurrentSession(scope)) throw new SessionSupersededError();
}

export function captureSession(): SessionScope {
  if (bridge === null) return UNBRIDGED_SCOPE;
  return { generation: bridge.getGeneration(), userId: bridge.getUserId() };
}

export function getAuthBridge(): Nullable<AuthBridge> {
  return bridge;
}

export function isCurrentSession(scope: SessionScope): boolean {
  const current = captureSession();
  if (scope.generation !== current.generation) return false;
  return scope.userId === null || scope.userId === current.userId;
}

export function registerAuthBridge(next: AuthBridge): void {
  bridge = next;
}
