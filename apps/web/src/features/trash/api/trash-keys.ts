import type { TrashControllerListParams } from "@/shared/api/generated/model";

const TRASH_ROOT = "/api/trash";

export const trashKeys = {
  list: (params: TrashControllerListParams) => [TRASH_ROOT, "list", params] as const,
  root: [TRASH_ROOT] as const,
  summary: [TRASH_ROOT, "summary"] as const,
};
