import type { Nullable, TagCatalogListItem } from "@app/shared";

import { PaginatedTagCatalogSchema } from "@app/shared";

import { tagsControllerCatalog } from "@/shared/api/generated/endpoints/tags/tags";

export async function readFreshTag({
  id,
  name,
}: {
  id: string;
  name: string;
}): Promise<Nullable<TagCatalogListItem>> {
  const page = PaginatedTagCatalogSchema.parse(await tagsControllerCatalog({ q: name }));
  return page.items.find((tag) => tag.id === id) ?? null;
}
