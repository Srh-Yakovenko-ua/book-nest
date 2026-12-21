import type { CharacterRevealFieldKey } from "@app/shared";

import { CharacterRevealFieldKeySchema } from "@app/shared";

import { assertNever } from "../../../core/assert-never.js";

export type GlobalDetailsIntent =
  { kind: "owner_edit" } | { kind: "reader"; revealFieldIds: readonly CharacterRevealFieldKey[] };

export function revealedFieldsOfIntent(
  intent: GlobalDetailsIntent,
): ReadonlySet<CharacterRevealFieldKey> {
  switch (intent.kind) {
    case "owner_edit":
      return new Set(CharacterRevealFieldKeySchema.options);
    case "reader":
      return new Set(intent.revealFieldIds);
    default:
      return assertNever(intent);
  }
}
