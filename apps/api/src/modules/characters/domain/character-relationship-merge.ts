import type {
  Nullable,
  RelationshipDirectionality,
  RelationshipIdentity,
  RelationshipRuleFinding,
  RelationshipType,
} from "@app/shared";

import {
  isDuplicateRelationship,
  normalizeName,
  RelationshipDirectionalitySchema,
  RelationshipTypeSchema,
} from "@app/shared";

import type { LineageEdgeSource } from "./character-relationship-rule-findings.js";
import type { UpdateBookStateData } from "./character-relationship-write.js";

import {
  buildLineageLockKey,
  buildRelationshipLockKey,
  buildRelationshipPairLockKey,
  canonicalizeRelationshipEndpoints,
  isLineageRelationshipType,
} from "./character-relationship-graph.js";
import { collectRelationshipRuleFindings } from "./character-relationship-rule-findings.js";

export type MergeRelationshipBookState = UpdateBookStateData & {
  bookId: string;
  id: string;
};

export type MergeRelationshipRow = RelationshipRepoint & {
  bookStates: MergeRelationshipBookState[];
  category: string;
  customType: Nullable<string>;
  directionality: string;
  isCanonical: boolean;
  type: string;
};

export type RelationshipMergeConflict = {
  kind: "book_state" | "edge_values" | "self_edge";
  relationshipId: string;
};

export type RelationshipMergePlan = {
  coalescedStateIds: string[];
  conflicts: RelationshipMergeConflict[];
  dropIds: string[];
  labelFills: MergeRelationshipRow[];
  repoints: MergeRelationshipRow[];
  stateTransfers: RelationshipStateTransfer[];
  survivorOnlyRows: MergeRelationshipRow[];
};

export type RelationshipRepoint = {
  id: string;
  sourceCharacterId: string;
  sourceLabel: Nullable<string>;
  targetCharacterId: string;
  targetLabel: Nullable<string>;
};

export type RelationshipStateTransfer = {
  stateIds: string[];
  toRelationshipId: string;
};

type EdgeLabels = Pick<MergeRelationshipRow, "sourceLabel" | "targetLabel">;

type MergeParties = {
  loserId: string;
  survivorId: string;
};

type ParsedEdgeKind = {
  directionality: RelationshipDirectionality;
  type: RelationshipType;
};

type RetainedRelationship = {
  isFilled: boolean;
  origin: "loser" | "survivor";
  row: MergeRelationshipRow;
  stateByBookId: Map<string, MergeRelationshipBookState>;
};

const MEANINGFUL_STATE_FIELDS = [
  "description",
  "endedAudioSeconds",
  "endedChapter",
  "endedPage",
  "hideRelationshipAsSpoiler",
  "introducedAudioSeconds",
  "introducedChapter",
  "introducedPage",
  "isDescriptionSpoiler",
  "isTypeSpoiler",
  "status",
] as const satisfies readonly (keyof UpdateBookStateData)[];

export function buildRelationshipMergeLockKeys({
  loserId,
  loserRows,
  survivorId,
  userId,
}: MergeParties & { loserRows: MergeRelationshipRow[]; userId: string }): string[] {
  const pairKeys = new Set<string>();
  const identityKeys = new Set<string>();
  for (const loserRow of loserRows) {
    const projected = projectLoserRelationship({ loserId, row: loserRow, survivorId });
    for (const row of [loserRow, projected]) {
      pairKeys.add(
        buildRelationshipPairLockKey({
          firstCharacterId: row.sourceCharacterId,
          secondCharacterId: row.targetCharacterId,
          userId,
        }),
      );
    }
    identityKeys.add(buildRelationshipLockKey({ ...toRelationshipIdentity(projected), userId }));
  }
  const lineageKeys = hasLineageRelationship(loserRows) ? [buildLineageLockKey(userId)] : [];
  return [...lineageKeys, ...[...pairKeys].sort(), ...[...identityKeys].sort()];
}

export function collectMergeRuleFindings({
  lineageEdges,
  loserId,
  plan,
  survivorId,
}: MergeParties & {
  lineageEdges: LineageEdgeSource[];
  plan: Pick<RelationshipMergePlan, "repoints" | "survivorOnlyRows">;
}): RelationshipRuleFinding[] {
  const mergedIds = new Set([loserId, survivorId]);
  const edgesBetweenOthers = lineageEdges.filter(
    (edge) => !mergedIds.has(edge.sourceCharacterId) && !mergedIds.has(edge.targetCharacterId),
  );
  return plan.repoints.flatMap((row) =>
    collectRelationshipRuleFindings({
      candidate: {
        sourceCharacterId: row.sourceCharacterId,
        targetCharacterId: row.targetCharacterId,
        type: RelationshipTypeSchema.parse(row.type),
      },
      lineageEdges: [...edgesBetweenOthers, ...plan.survivorOnlyRows],
      pairRelationships: plan.survivorOnlyRows,
    }),
  );
}

export function hasLineageRelationship(rows: { type: string }[]): boolean {
  return rows.some((row) => isLineageRelationshipType(RelationshipTypeSchema.parse(row.type)));
}

export function planRelationshipMerge({
  loserId,
  loserRows,
  survivorId,
  survivorRows,
}: MergeParties & {
  loserRows: MergeRelationshipRow[];
  survivorRows: MergeRelationshipRow[];
}): RelationshipMergePlan {
  const retained = survivorRows.map((row) => toRetainedRelationship({ origin: "survivor", row }));
  const sharedIds = new Set<string>();
  const coalescedStateIds: string[] = [];
  const conflicts: RelationshipMergeConflict[] = [];
  const dropIds: string[] = [];
  const stateTransfers: RelationshipStateTransfer[] = [];

  for (const loserRow of loserRows) {
    const projected = projectLoserRelationship({ loserId, row: loserRow, survivorId });
    if (projected.sourceCharacterId === projected.targetCharacterId) {
      conflicts.push({ kind: "self_edge", relationshipId: loserRow.id });
      dropIds.push(loserRow.id);
      continue;
    }
    const identity = toRelationshipIdentity(projected);
    const duplicates = retained.filter(({ row }) =>
      isDuplicateRelationship({ candidate: row, identity }),
    );
    if (duplicates.length === 0) {
      retained.push(toRetainedRelationship({ origin: "loser", row: projected }));
      continue;
    }
    for (const { row } of duplicates) {
      sharedIds.add(row.id);
    }
    dropIds.push(loserRow.id);
    const keeper = duplicates.find(({ row }) => canAbsorbEdge({ dropped: projected, kept: row }));
    if (keeper === undefined || wouldRevealLabel({ dropped: projected, keeper })) {
      conflicts.push({ kind: "edge_values", relationshipId: loserRow.id });
      continue;
    }
    fillMissingLabels({ dropped: projected, keeper });
    const absorbed = absorbBookStates({ keeper, states: projected.bookStates });
    coalescedStateIds.push(...absorbed.coalescedIds);
    if (absorbed.transferredIds.length > 0) {
      stateTransfers.push({ stateIds: absorbed.transferredIds, toRelationshipId: keeper.row.id });
    }
    if (absorbed.hasConflict) {
      conflicts.push({ kind: "book_state", relationshipId: loserRow.id });
    }
  }

  return {
    coalescedStateIds,
    conflicts,
    dropIds,
    labelFills: retained
      .filter(({ isFilled, origin }) => origin === "survivor" && isFilled)
      .map(({ row }) => row),
    repoints: retained.filter(({ origin }) => origin === "loser").map(({ row }) => row),
    stateTransfers,
    survivorOnlyRows: survivorRows.filter((row) => !sharedIds.has(row.id)),
  };
}

function absorbBookStates({
  keeper,
  states,
}: {
  keeper: RetainedRelationship;
  states: MergeRelationshipBookState[];
}): { coalescedIds: string[]; hasConflict: boolean; transferredIds: string[] } {
  const coalescedIds: string[] = [];
  const transferredIds: string[] = [];
  let hasConflict = false;
  for (const state of states) {
    const kept = keeper.stateByBookId.get(state.bookId);
    if (kept === undefined) {
      keeper.stateByBookId.set(state.bookId, state);
      transferredIds.push(state.id);
      continue;
    }
    if (MEANINGFUL_STATE_FIELDS.every((field) => kept[field] === state[field])) {
      coalescedIds.push(state.id);
      continue;
    }
    hasConflict = true;
  }
  return { coalescedIds, hasConflict, transferredIds };
}

function canAbsorbEdge({
  dropped,
  kept,
}: {
  dropped: MergeRelationshipRow;
  kept: MergeRelationshipRow;
}): boolean {
  const labels = labelsInOrderOf({ kept, row: dropped });
  return (
    kept.category === dropped.category &&
    kept.directionality === dropped.directionality &&
    (kept.isCanonical || !dropped.isCanonical) &&
    isCompatibleLabel({ dropped: labels.sourceLabel, kept: kept.sourceLabel }) &&
    isCompatibleLabel({ dropped: labels.targetLabel, kept: kept.targetLabel })
  );
}

function fillMissingLabels({
  dropped,
  keeper,
}: {
  dropped: MergeRelationshipRow;
  keeper: RetainedRelationship;
}): void {
  const { row } = keeper;
  const labels = labelsInOrderOf({ kept: row, row: dropped });
  const sourceLabel = row.sourceLabel ?? labels.sourceLabel;
  const targetLabel = row.targetLabel ?? labels.targetLabel;
  if (sourceLabel === row.sourceLabel && targetLabel === row.targetLabel) {
    return;
  }
  keeper.row = { ...row, sourceLabel, targetLabel };
  keeper.isFilled = true;
}

function hidesRelationshipType({
  hideRelationshipAsSpoiler,
  isTypeSpoiler,
}: MergeRelationshipBookState): boolean {
  return hideRelationshipAsSpoiler || isTypeSpoiler;
}

function isCompatibleLabel({
  dropped,
  kept,
}: {
  dropped: Nullable<string>;
  kept: Nullable<string>;
}): boolean {
  return dropped === null || kept === null || dropped === kept;
}

function labelsInOrderOf({
  kept,
  row,
}: {
  kept: MergeRelationshipRow;
  row: MergeRelationshipRow;
}): EdgeLabels {
  return kept.sourceCharacterId === row.sourceCharacterId
    ? { sourceLabel: row.sourceLabel, targetLabel: row.targetLabel }
    : { sourceLabel: row.targetLabel, targetLabel: row.sourceLabel };
}

function parseEdgeKind(row: { directionality: string; type: string }): ParsedEdgeKind {
  return {
    directionality: RelationshipDirectionalitySchema.parse(row.directionality),
    type: RelationshipTypeSchema.parse(row.type),
  };
}

function projectLoserRelationship({
  loserId,
  row,
  survivorId,
}: MergeParties & { row: MergeRelationshipRow }): MergeRelationshipRow {
  const canonical = canonicalizeRelationshipEndpoints({
    directionality: parseEdgeKind(row).directionality,
    sourceCharacterId: row.sourceCharacterId === loserId ? survivorId : row.sourceCharacterId,
    sourceLabel: row.sourceLabel,
    targetCharacterId: row.targetCharacterId === loserId ? survivorId : row.targetCharacterId,
    targetLabel: row.targetLabel,
  });
  return { ...row, ...canonical };
}

function toRelationshipIdentity(row: MergeRelationshipRow): RelationshipIdentity {
  return {
    ...parseEdgeKind(row),
    normalizedCustomType: row.customType === null ? null : normalizeName(row.customType),
    sourceCharacterId: row.sourceCharacterId,
    targetCharacterId: row.targetCharacterId,
  };
}

function toRetainedRelationship({
  origin,
  row,
}: Pick<RetainedRelationship, "origin" | "row">): RetainedRelationship {
  return {
    isFilled: false,
    origin,
    row,
    stateByBookId: new Map(row.bookStates.map((state) => [state.bookId, state] as const)),
  };
}

function wouldRevealLabel({
  dropped,
  keeper,
}: {
  dropped: MergeRelationshipRow;
  keeper: RetainedRelationship;
}): boolean {
  const { row } = keeper;
  const labels = labelsInOrderOf({ kept: row, row: dropped });
  const labelPairs = [
    { dropped: labels.sourceLabel, kept: row.sourceLabel },
    { dropped: labels.targetLabel, kept: row.targetLabel },
  ];
  const keptStates = [...keeper.stateByBookId.values()];
  const isDroppedLabelRevealed =
    labelPairs.some((label) => label.kept === null && label.dropped !== null) &&
    dropped.bookStates.some(hidesRelationshipType) &&
    !keptStates.every(hidesRelationshipType);
  const isKeptLabelRevealed =
    labelPairs.some((label) => label.dropped === null && label.kept !== null) &&
    keptStates.some(hidesRelationshipType) &&
    !dropped.bookStates.every(hidesRelationshipType);
  return isDroppedLabelRevealed || isKeptLabelRevealed;
}
