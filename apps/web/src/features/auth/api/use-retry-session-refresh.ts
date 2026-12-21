import { useMutation } from "@tanstack/react-query";

import { singleFlightRefresh } from "../lib/single-flight-refresh";
import { authKeys } from "./auth-keys";

export function useRetrySessionRefresh() {
  return useMutation({ mutationFn: singleFlightRefresh, mutationKey: authKeys.sessionChange });
}
