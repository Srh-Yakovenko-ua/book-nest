import type {
  Nullable,
  RelationshipRuleFinding,
  RelationshipRuleResponseSeverity,
} from "@app/shared";

import {
  CHARACTER_RELATIONSHIP_ERROR_CODES,
  RelationshipRuleFindingsDetailsSchema,
} from "@app/shared";

import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";

import type { RelationshipFormField } from "./relationship-form-schema";

const INITIAL_BOOK_STATE_PATH = /^initialBookStates\.\d+\./;

const SERVER_FIELD_TO_FORM_FIELD = {
  bookId: "bookId",
  category: "category",
  customType: "customType",
  description: "bookState.description",
  directionality: "directionality",
  endedAudioSeconds: "bookState.endedAudio",
  endedChapter: "bookState.endedChapter",
  endedPage: "bookState.endedPage",
  hideRelationshipAsSpoiler: "bookState.hideRelationshipAsSpoiler",
  introducedAudioSeconds: "bookState.introducedAudio",
  introducedChapter: "bookState.introducedChapter",
  introducedPage: "bookState.introducedPage",
  isCanonical: "isCanonical",
  isDescriptionSpoiler: "bookState.isDescriptionSpoiler",
  isTypeSpoiler: "bookState.isTypeSpoiler",
  sourceCharacterId: "source",
  sourceLabel: "sourceLabel",
  status: "bookState.status",
  targetCharacterId: "target",
  targetLabel: "targetLabel",
  type: "type",
} as const satisfies Record<string, RelationshipFormField>;

export type RelationshipFieldErrorReason =
  | "bookContextInvalid"
  | "bookNotFound"
  | "characterNotFound"
  | "directionMismatch"
  | "duplicate"
  | "selfReference";

export type RelationshipSaveError =
  | { field: RelationshipFormField; kind: "field"; reason: RelationshipFieldErrorReason }
  | { fields: readonly RelationshipFormField[]; kind: "invalid" }
  | { findings: readonly RelationshipRuleFinding[]; kind: "rules" }
  | { kind: "gone" }
  | { kind: "unknown" };

type ServerField = keyof typeof SERVER_FIELD_TO_FORM_FIELD;

export function isRelationshipDuplicateError(error: unknown): boolean {
  return error instanceof ApiError && error.code === CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate;
}

export function isRelationshipGone(error: unknown): boolean {
  return isApiErrorStatus(error, HTTP_STATUS.notFound);
}

export function toRelationshipSaveError(error: unknown): RelationshipSaveError {
  if (!(error instanceof ApiError)) return { kind: "unknown" };

  switch (error.code) {
    case CHARACTER_RELATIONSHIP_ERROR_CODES.bookContextInvalid:
      return { field: "bookId", kind: "field", reason: "bookContextInvalid" };
    case CHARACTER_RELATIONSHIP_ERROR_CODES.bookNotFound:
      return { field: "bookId", kind: "field", reason: "bookNotFound" };
    case CHARACTER_RELATIONSHIP_ERROR_CODES.characterNotFound:
      return { field: "target", kind: "field", reason: "characterNotFound" };
    case CHARACTER_RELATIONSHIP_ERROR_CODES.directionMismatch:
      return { field: "type", kind: "field", reason: "directionMismatch" };
    case CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate:
      return { field: "type", kind: "field", reason: "duplicate" };
    case CHARACTER_RELATIONSHIP_ERROR_CODES.ruleConflict:
      return {
        findings: toRuleFindings({ details: error.details, fallbackSeverity: "block" }),
        kind: "rules",
      };
    case CHARACTER_RELATIONSHIP_ERROR_CODES.ruleWarning:
      return {
        findings: toRuleFindings({ details: error.details, fallbackSeverity: "warning" }),
        kind: "rules",
      };
    case CHARACTER_RELATIONSHIP_ERROR_CODES.selfReference:
      return { field: "target", kind: "field", reason: "selfReference" };
    default:
      break;
  }

  if (error.fieldErrors !== undefined && error.fieldErrors.length > 0) {
    return {
      fields: error.fieldErrors.flatMap((fieldError) => {
        const field = toRelationshipFormField(fieldError.field);
        return field === null ? [] : [field];
      }),
      kind: "invalid",
    };
  }
  if (error.status === HTTP_STATUS.notFound) return { kind: "gone" };
  return { kind: "unknown" };
}

function isServerField(field: string): field is ServerField {
  return Object.hasOwn(SERVER_FIELD_TO_FORM_FIELD, field);
}

function toRelationshipFormField(serverField: string): Nullable<RelationshipFormField> {
  const field = serverField.replace(INITIAL_BOOK_STATE_PATH, "");
  return isServerField(field) ? SERVER_FIELD_TO_FORM_FIELD[field] : null;
}

function toRuleFindings({
  details,
  fallbackSeverity,
}: {
  details: Record<string, unknown> | undefined;
  fallbackSeverity: RelationshipRuleResponseSeverity;
}): readonly RelationshipRuleFinding[] {
  const parsed = RelationshipRuleFindingsDetailsSchema.safeParse(details);
  if (parsed.success) return parsed.data.findings;
  return [{ relationshipId: null, rule: null, severity: fallbackSeverity }];
}
