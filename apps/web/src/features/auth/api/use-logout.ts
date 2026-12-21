import { useMutation } from "@tanstack/react-query";

import { signOut } from "../lib/sign-out";
import { authKeys } from "./auth-keys";

export function useLogout() {
  return useMutation({
    mutationFn: signOut,
    mutationKey: authKeys.sessionChange,
    networkMode: "always",
  });
}
