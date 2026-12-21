import type { CharacterTheorySort } from "@app/shared";

import type { Prisma } from "../../../generated/prisma/client.js";

export const THEORY_LIST_ORDER_BY: Record<
  CharacterTheorySort,
  Prisma.CharacterTheoryOrderByWithRelationInput[]
> = {
  newest: [{ createdAt: "desc" }, { id: "asc" }],
  oldest: [{ createdAt: "asc" }, { id: "asc" }],
  recently_updated: [{ updatedAt: "desc" }, { id: "asc" }],
  status: [{ status: "asc" }, { createdAt: "desc" }, { id: "asc" }],
};
