import { useQueryClient } from "@tanstack/react-query";

import { matchesNotesKey } from "./notes-keys";

export function useRereadNotes() {
  const queryClient = useQueryClient();

  return () => {
    void queryClient.refetchQueries({ predicate: matchesNotesKey, stale: true, type: "active" });
  };
}
