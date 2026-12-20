import { ListDeletionPreviewSchema } from "@app/shared";
import { createZodDto } from "nestjs-zod";

export const ListDeletionPreviewDto = createZodDto(ListDeletionPreviewSchema);

Object.defineProperty(ListDeletionPreviewDto, "name", {
  value: "ListDeletionPreviewDto",
});
