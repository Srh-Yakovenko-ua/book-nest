import type { ValueOf } from "@app/shared";

import { ApiError } from "@/lib/http-client";

const MEDIA_REJECTIONS = {
  CORRUPTED_IMAGE: "decode",
  FILE_TOO_LARGE: "size",
  IMAGE_TOO_LARGE: "pixels",
  INVALID_CROP: "decode",
  UNSUPPORTED_FILE_TYPE: "type",
} as const;

const PAYLOAD_TOO_LARGE_STATUS = 413;

export type ImageUploadError = "network" | ValueOf<typeof MEDIA_REJECTIONS>;

export function imageUploadErrorOf(error: unknown): ImageUploadError {
  if (!(error instanceof ApiError)) return "network";
  if (error.status === PAYLOAD_TOO_LARGE_STATUS) return "size";
  return isMediaRejection(error.code) ? MEDIA_REJECTIONS[error.code] : "network";
}

function isMediaRejection(code: string | undefined): code is keyof typeof MEDIA_REJECTIONS {
  return code !== undefined && Object.hasOwn(MEDIA_REJECTIONS, code);
}
