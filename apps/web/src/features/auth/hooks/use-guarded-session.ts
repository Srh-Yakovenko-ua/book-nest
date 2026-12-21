"use client";

import { assertNever } from "@/lib/assert-never";

import { useAuthStore } from "../model/auth-store";

type GuardedSession =
  | { generation: number; kind: "signed-in" }
  | { kind: "checking" }
  | { kind: "recovering" }
  | { kind: "signed-out" };

export function useGuardedSession(): GuardedSession {
  const generation = useAuthStore((state) => state.generation);
  const hasUser = useAuthStore((state) => state.user !== null);
  const status = useAuthStore((state) => state.status);

  switch (status) {
    case "authenticated":
      return hasUser ? { generation, kind: "signed-in" } : { kind: "checking" };
    case "expired":
    case "sign-out-unconfirmed":
    case "signing-out":
    case "unauthenticated":
      return { kind: "signed-out" };
    case "loading":
      return { kind: "checking" };
    case "recovering":
      return hasUser ? { generation, kind: "signed-in" } : { kind: "recovering" };
    default:
      return assertNever(status);
  }
}
