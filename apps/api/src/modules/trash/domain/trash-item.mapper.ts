import type { Nullable, TrashItemView, TrashParentLocator } from "@app/shared";

import { TrashEntityTypeSchema } from "@app/shared";

import type { TrashRow } from "../infrastructure/trash.repository.js";

export function toTrashItemView(row: TrashRow): TrashItemView {
  return {
    context: row.context,
    deletedAt: row.deletedAt.toISOString(),
    entityType: TrashEntityTypeSchema.parse(row.entityType),
    id: row.id,
    parent: toParentLocator(row),
    purgeAt: row.purgeAt.toISOString(),
    title: row.title,
  };
}

function toParentLocator({ parentId, parentType }: TrashRow): Nullable<TrashParentLocator> {
  if (parentId === null || parentType === null) {
    return null;
  }
  return { id: parentId, type: parentType };
}
