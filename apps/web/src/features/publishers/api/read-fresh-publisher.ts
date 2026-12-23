import type { LibraryPublisherDetail } from "@app/shared";

import { LibraryPublisherDetailSchema } from "@app/shared";

import { publishersControllerLibraryDetail } from "@/shared/api/generated/endpoints/publishers/publishers";

export async function readFreshPublisher(id: string): Promise<LibraryPublisherDetail> {
  return LibraryPublisherDetailSchema.parse(await publishersControllerLibraryDetail(id));
}
