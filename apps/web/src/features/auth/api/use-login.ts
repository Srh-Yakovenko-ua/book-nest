import type { LoginInput } from "@app/shared";

import { useMutation } from "@tanstack/react-query";

import { authControllerLogin } from "@/shared/api/generated/endpoints/auth/auth";

import { openSession } from "../lib/open-session";
import { authKeys } from "./auth-keys";

export function useLogin() {
  return useMutation({
    mutationFn: (input: LoginInput) => openSession(() => authControllerLogin(input)),
    mutationKey: authKeys.sessionChange,
  });
}
