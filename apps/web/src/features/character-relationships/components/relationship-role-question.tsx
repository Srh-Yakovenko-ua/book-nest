"use client";

import type { Nullable } from "@app/shared";
import type { Ref } from "react";

import { collapseSpaces } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

import type {
  CreateOrientation,
  RelationshipRolePair,
} from "../model/relationship-create-semantics";

import {
  toCreateOrientation,
  toRelationshipCreateEdge,
} from "../model/relationship-create-semantics";
import { resolveRelationshipDirectionality } from "../model/relationship-form-input";
import { useRelationshipSemanticsText } from "../model/use-relationship-semantics-text";

const RELATIONSHIP_ROLE_QUESTION = {
  announceDelayMs: 800,
} as const;

type RelationshipRoleQuestionProps = {
  committedCustomName: string;
  errorId: Nullable<string>;
  groupRef: Ref<HTMLDivElement>;
  onRoleChange: (role: CreateOrientation) => void;
  pair: Nullable<RelationshipRolePair>;
  questionId: string;
  role: Nullable<CreateOrientation>;
};

type RoleChoiceProps = Omit<RelationshipRoleQuestionProps, "committedCustomName" | "pair"> & {
  pair: RelationshipRolePair;
  question: string;
  summary: Nullable<string>;
};

export function RelationshipRoleQuestion({
  committedCustomName,
  errorId,
  groupRef,
  onRoleChange,
  pair,
  questionId,
  role,
}: RelationshipRoleQuestionProps) {
  const text = useRelationshipSemanticsText();
  const edge = pair === null ? null : toRelationshipCreateEdge({ draft: pair, orientation: role });
  const announcedEdge =
    pair === null
      ? null
      : toRelationshipCreateEdge({
          draft: { ...pair, customType: committedCustomName },
          orientation: role,
        });
  const summary = edge === null ? null : text.summary(edge);
  const announcement = useDebouncedValue(
    announcedEdge === null ? "" : text.summary(announcedEdge),
    RELATIONSHIP_ROLE_QUESTION.announceDelayMs,
  );

  return (
    <>
      {pair !== null && resolveRelationshipDirectionality(pair) === "directed" ? (
        <RoleChoice
          errorId={errorId}
          groupRef={groupRef}
          onRoleChange={onRoleChange}
          pair={pair}
          question={text.question({ customName: collapseSpaces(pair.customType), type: pair.type })}
          questionId={questionId}
          role={role}
          summary={summary}
        />
      ) : (
        <RoleSummary text={summary} />
      )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </>
  );
}

function RoleChoice({
  errorId,
  groupRef,
  onRoleChange,
  pair,
  question,
  questionId,
  role,
  summary,
}: RoleChoiceProps) {
  const t = useTranslations("relationships.editor.role");
  const optionIdPrefix = useId();
  const options = [
    { orientation: "forward", participant: pair.source },
    { orientation: "reverse", participant: pair.target },
  ] as const;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-sm font-medium text-foreground" id={questionId}>
        {question}
      </span>
      <RadioGroup
        aria-describedby={errorId ?? undefined}
        aria-invalid={errorId === null ? undefined : true}
        aria-labelledby={questionId}
        className="gap-1 sm:grid-cols-2 sm:gap-x-4"
        onValueChange={(next) => {
          const parsed = toCreateOrientation(next);
          if (parsed !== null) onRoleChange(parsed);
        }}
        ref={groupRef}
        required
        value={role ?? ""}
      >
        {options.map(({ orientation, participant }) => (
          <Label
            className="min-w-0 cursor-pointer items-start gap-3 py-1.5 leading-snug font-normal max-sm:min-h-11"
            htmlFor={`${optionIdPrefix}-${orientation}`}
            key={orientation}
          >
            <RadioGroupItem
              className="mt-0.5"
              id={`${optionIdPrefix}-${orientation}`}
              value={orientation}
            />
            <span className="min-w-0 wrap-anywhere text-foreground">{participant.name}</span>
          </Label>
        ))}
      </RadioGroup>
      {errorId === null ? null : <FieldError error={{ message: t("required") }} id={errorId} />}
      <RoleSummary text={summary} />
    </div>
  );
}

function RoleSummary({ text }: { text: Nullable<string> }) {
  if (text === null) return null;
  return <p className="text-sm wrap-anywhere text-muted-foreground">{text}</p>;
}
