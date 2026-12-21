import { HTTP_STATUS } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";

export class RetiredEntityError extends ApiError {
  constructor() {
    super(HTTP_STATUS.notFound, "This item is no longer available");
    this.name = "RetiredEntityError";
  }
}
