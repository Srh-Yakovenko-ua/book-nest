import { createHash, randomBytes } from "node:crypto";

export const LIST_RETURN_MARKER = {
  pruneBatchSize: 500,
  pruneMaxBatchesPerSweep: 20,
  tokenBytes: 32,
  ttlHours: 24,
} as const satisfies Record<string, number>;

type IssuedReturnToken = {
  returnToken: string;
  tokenHash: string;
};

export function hashReturnToken(returnToken: string): string {
  return createHash("sha256").update(returnToken).digest("hex");
}

export function issueReturnToken(): IssuedReturnToken {
  const returnToken = randomBytes(LIST_RETURN_MARKER.tokenBytes).toString("base64url");
  return { returnToken, tokenHash: hashReturnToken(returnToken) };
}
