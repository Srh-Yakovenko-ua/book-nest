import { createHash } from "node:crypto";

const FINGERPRINT_ALGORITHM = "sha256";

type ImpactScope = Readonly<Record<string, number>>;

export function fingerprintImpact(scope: ImpactScope): string {
  const canonical = Object.entries(scope)
    .sort(([leftKey], [rightKey]) => (leftKey < rightKey ? -1 : 1))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  return createHash(FINGERPRINT_ALGORITHM).update(canonical).digest("base64url");
}

export function isImpactConsented({
  currentImpact,
  expectedImpact,
  removalScope,
}: {
  currentImpact: string;
  expectedImpact: string | undefined;
  removalScope: ImpactScope;
}): boolean {
  if (expectedImpact === undefined) {
    return Object.values(removalScope).every((count) => count === 0);
  }
  return expectedImpact === currentImpact;
}
