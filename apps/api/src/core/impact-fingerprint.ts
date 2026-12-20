import { createHash } from "node:crypto";

const FINGERPRINT_ALGORITHM = "sha256";

export function fingerprintImpact(scope: Readonly<Record<string, number>>): string {
  const canonical = Object.entries(scope)
    .sort(([leftKey], [rightKey]) => (leftKey < rightKey ? -1 : 1))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  return createHash(FINGERPRINT_ALGORITHM).update(canonical).digest("base64url");
}
