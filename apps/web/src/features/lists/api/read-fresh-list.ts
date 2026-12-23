import type { CustomListDetail } from "@app/shared";

import { CustomListDetailSchema } from "@app/shared";

import { listDetailsControllerDetail } from "@/shared/api/generated/endpoints/lists/lists";

export async function readFreshList(listId: string): Promise<CustomListDetail> {
  const response = await listDetailsControllerDetail(listId, { pageNumber: 1, pageSize: 1 });
  return CustomListDetailSchema.parse(response);
}
