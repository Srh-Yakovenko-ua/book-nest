import { applyDecorators } from "@nestjs/common";
import { ApiConflictResponse, ApiQuery } from "@nestjs/swagger";

export const ApiTrashRestore = () =>
  applyDecorators(
    ApiQuery({
      description:
        "The deletedAt stamp of the deletion being undone; when sent, only that deletion is restored",
      name: "expectedDeletedAt",
      required: false,
      schema: { format: "date-time", type: "string" },
    }),
    ApiConflictResponse({
      description:
        "Restore refused: already active, a later deletion, inactive parent, or a name or slot conflict (see the error code)",
    }),
  );
