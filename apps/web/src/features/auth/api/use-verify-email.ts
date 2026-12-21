import type { VerifyEmailInput } from "@app/shared";

import { useMutation } from "@tanstack/react-query";

import { authControllerVerifyEmail } from "@/shared/api/generated/endpoints/auth/auth";

import { openSession } from "../lib/open-session";
import { authKeys } from "./auth-keys";

export function useVerifyEmail() {
  return useMutation({
    mutationFn: (input: VerifyEmailInput) => openSession(() => authControllerVerifyEmail(input)),
    mutationKey: authKeys.sessionChange,
  });
}
