import type { CharacterMergeCounts, Nullable } from "@app/shared";

import type {
  RelationshipMergePlan,
  RelationshipRepoint,
  RelationshipStateTransfer,
} from "./character-relationship-merge.js";

export type AppearanceMergePlan = KeyedRepointPlan & {
  factReparents: FactReparent[];
};

export type CharacterMergePlan = {
  coalescedRelationshipStateIds: string[];
  counts: CharacterMergeCounts;
  dropAliasIds: string[];
  dropBookCharacterIds: string[];
  dropFormIds: string[];
  dropMembershipIds: string[];
  droppedMediaIds: string[];
  dropRelationshipIds: string[];
  dropTagIds: string[];
  factReparents: FactReparent[];
  relationshipLabelFills: RelationshipRepoint[];
  relationshipRepoints: RelationshipRepoint[];
  relationshipStateTransfers: RelationshipStateTransfer[];
  repointAliasIds: string[];
  repointBookCharacterIds: string[];
  repointFormIds: string[];
  repointMembershipIds: string[];
  repointTagIds: string[];
};

export type CharacterMergePlanInput = {
  loserAliases: { bookId: Nullable<string>; id: string; normalizedName: string; type: string }[];
  loserAvatarMediaId: Nullable<string>;
  loserBookCharacters: LoserAppearance[];
  loserForms: { id: string; normalizedName: string; portraitMediaId: Nullable<string> }[];
  loserMemberships: { bookId: Nullable<string>; groupId: string; id: string }[];
  loserTagIds: string[];
  loserTheoryCount: number;
  relationshipPlan: Pick<
    RelationshipMergePlan,
    "coalescedStateIds" | "dropIds" | "labelFills" | "repoints" | "stateTransfers"
  >;
  survivorAliasKeys: { bookId: Nullable<string>; normalizedName: string; type: string }[];
  survivorAppearances: SurvivorAppearance[];
  survivorFormKeys: string[];
  survivorMembershipKeys: { bookId: Nullable<string>; groupId: string }[];
  survivorTagIds: string[];
};

export type FactReparent = {
  fromBookCharacterId: string;
  toBookCharacterId: string;
};

export type KeyedEntry = {
  id: string;
  key: string;
};

export type KeyedRepointPlan = {
  dropIds: string[];
  repointIds: string[];
};

export type LoserAppearance = {
  bookId: string;
  factCount: number;
  id: string;
  portraitMediaId: Nullable<string>;
  roleCount: number;
};

export type SurvivorAppearance = {
  bookId: string;
  id: string;
};

export function aliasMergeKey({
  bookId,
  normalizedName,
  type,
}: {
  bookId: Nullable<string>;
  normalizedName: string;
  type: string;
}): string {
  return `${bookId ?? "global"}::${normalizedName}::${type}`;
}

export function buildCharacterMergePlan(input: CharacterMergePlanInput): CharacterMergePlan {
  const bookCharacters = resolveAppearanceMerge({
    loserBookCharacters: input.loserBookCharacters,
    survivorAppearances: input.survivorAppearances,
  });
  const aliases = resolveKeyedRepoint({
    loserEntries: input.loserAliases.map((row) => ({ id: row.id, key: aliasMergeKey(row) })),
    survivorKeys: new Set(input.survivorAliasKeys.map((key) => aliasMergeKey(key))),
  });
  const memberships = resolveKeyedRepoint({
    loserEntries: input.loserMemberships.map((row) => ({
      id: row.id,
      key: membershipMergeKey(row),
    })),
    survivorKeys: new Set(input.survivorMembershipKeys.map((key) => membershipMergeKey(key))),
  });
  const tags = resolveKeyedRepoint({
    loserEntries: input.loserTagIds.map((tagId) => ({ id: tagId, key: tagId })),
    survivorKeys: new Set(input.survivorTagIds),
  });
  const forms = resolveKeyedRepoint({
    loserEntries: input.loserForms.map((row) => ({ id: row.id, key: row.normalizedName })),
    survivorKeys: new Set(input.survivorFormKeys),
  });
  const { relationshipPlan } = input;

  const roleCountById = new Map(
    input.loserBookCharacters.map((row) => [row.id, row.roleCount] as const),
  );
  const portraitById = new Map(
    input.loserBookCharacters.map((row) => [row.id, row.portraitMediaId] as const),
  );
  const formPortraitById = new Map(
    input.loserForms.map((row) => [row.id, row.portraitMediaId] as const),
  );
  const sumRoles = (ids: string[]): number =>
    ids.reduce((total, id) => total + (roleCountById.get(id) ?? 0), 0);

  const droppedMediaIds = [
    ...new Set(
      [
        input.loserAvatarMediaId,
        ...bookCharacters.dropIds.map((id) => portraitById.get(id) ?? null),
        ...forms.dropIds.map((id) => formPortraitById.get(id) ?? null),
      ].filter((id): id is string => id !== null),
    ),
  ];

  const counts: CharacterMergeCounts = {
    aliases: { dropped: aliases.dropIds.length, moved: aliases.repointIds.length },
    appearances: {
      dropped: bookCharacters.dropIds.length,
      moved: bookCharacters.repointIds.length,
    },
    facts: {
      dropped: 0,
      moved: input.loserBookCharacters.reduce((total, row) => total + row.factCount, 0),
    },
    forms: { dropped: forms.dropIds.length, moved: forms.repointIds.length },
    memberships: { dropped: memberships.dropIds.length, moved: memberships.repointIds.length },
    relationships: {
      dropped: relationshipPlan.dropIds.length,
      moved: relationshipPlan.repoints.length,
    },
    roles: {
      dropped: sumRoles(bookCharacters.dropIds),
      moved: sumRoles(bookCharacters.repointIds),
    },
    tags: { dropped: tags.dropIds.length, moved: tags.repointIds.length },
    theories: { dropped: 0, moved: input.loserTheoryCount },
  };

  return {
    coalescedRelationshipStateIds: relationshipPlan.coalescedStateIds,
    counts,
    dropAliasIds: aliases.dropIds,
    dropBookCharacterIds: bookCharacters.dropIds,
    dropFormIds: forms.dropIds,
    dropMembershipIds: memberships.dropIds,
    droppedMediaIds,
    dropRelationshipIds: relationshipPlan.dropIds,
    dropTagIds: tags.dropIds,
    factReparents: bookCharacters.factReparents,
    relationshipLabelFills: relationshipPlan.labelFills,
    relationshipRepoints: relationshipPlan.repoints,
    relationshipStateTransfers: relationshipPlan.stateTransfers,
    repointAliasIds: aliases.repointIds,
    repointBookCharacterIds: bookCharacters.repointIds,
    repointFormIds: forms.repointIds,
    repointMembershipIds: memberships.repointIds,
    repointTagIds: tags.repointIds,
  };
}

export function membershipMergeKey({
  bookId,
  groupId,
}: {
  bookId: Nullable<string>;
  groupId: string;
}): string {
  return `${groupId}::${bookId ?? "global"}`;
}

export function resolveAppearanceMerge({
  loserBookCharacters,
  survivorAppearances,
}: {
  loserBookCharacters: LoserAppearance[];
  survivorAppearances: SurvivorAppearance[];
}): AppearanceMergePlan {
  const ownerIdByBookId = new Map(
    survivorAppearances.map((appearance) => [appearance.bookId, appearance.id] as const),
  );
  const repointIds: string[] = [];
  const dropIds: string[] = [];
  const factReparents: FactReparent[] = [];
  for (const appearance of loserBookCharacters) {
    const ownerId = ownerIdByBookId.get(appearance.bookId);
    if (ownerId === undefined) {
      ownerIdByBookId.set(appearance.bookId, appearance.id);
      repointIds.push(appearance.id);
      continue;
    }
    dropIds.push(appearance.id);
    factReparents.push({ fromBookCharacterId: appearance.id, toBookCharacterId: ownerId });
  }
  return { dropIds, factReparents, repointIds };
}

export function resolveKeyedRepoint({
  loserEntries,
  survivorKeys,
}: {
  loserEntries: KeyedEntry[];
  survivorKeys: Set<string>;
}): KeyedRepointPlan {
  const seen = new Set(survivorKeys);
  const repointIds: string[] = [];
  const dropIds: string[] = [];
  for (const entry of loserEntries) {
    if (seen.has(entry.key)) {
      dropIds.push(entry.id);
      continue;
    }
    seen.add(entry.key);
    repointIds.push(entry.id);
  }
  return { dropIds, repointIds };
}
