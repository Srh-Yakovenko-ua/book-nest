import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

import type { QuoteWriteData } from "../infrastructure/quotes.repository.js";

import { env } from "../../../config/env.js";

const TARGET_DIGEST = {
  encoding: "base64url",
  hash: "sha256",
  keyBytes: 32,
  purpose: "book-nest:quote-create-intent:v1",
  salt: "",
} as const;

const targetDigestKey = Buffer.from(
  hkdfSync(
    TARGET_DIGEST.hash,
    env.jwtRefreshSecret,
    TARGET_DIGEST.salt,
    TARGET_DIGEST.purpose,
    TARGET_DIGEST.keyBytes,
  ),
);

export function digestQuoteCreateTarget({
  bookId,
  data,
  issuedAt,
}: {
  bookId: string;
  data: QuoteWriteData;
  issuedAt: Date;
}): string {
  const target = { ...data, bookId: bookId.toLowerCase(), issuedAt: issuedAt.toISOString() };
  const canonical = JSON.stringify(
    Object.entries(target).sort(([leftKey], [rightKey]) => (leftKey < rightKey ? -1 : 1)),
  );
  return createHmac(TARGET_DIGEST.hash, targetDigestKey)
    .update(canonical)
    .digest(TARGET_DIGEST.encoding);
}

export function isSameQuoteCreateTarget({
  accepted,
  received,
}: {
  accepted: string;
  received: string;
}): boolean {
  const acceptedBytes = Buffer.from(accepted, TARGET_DIGEST.encoding);
  const receivedBytes = Buffer.from(received, TARGET_DIGEST.encoding);
  return (
    acceptedBytes.length === receivedBytes.length && timingSafeEqual(acceptedBytes, receivedBytes)
  );
}
