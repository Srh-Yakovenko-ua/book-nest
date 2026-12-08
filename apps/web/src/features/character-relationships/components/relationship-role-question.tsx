"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, Ref } from "react";

import { collapseSpaces } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";
import { FieldError } from "@/components/ui/field-error";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

import type {
  CreateOrientation,
  RelationshipRolePair,
} from "../model/relationship-create-semantics";
import type { RelationshipCreateKinSides } from "../model/use-relationship-semantics-text";

import {
  CREATE_ORIENTATIONS,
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
  orientations?: readonly CreateOrientation[];
  pair: Nullable<RelationshipRolePair>;
  questionId: string;
  role: Nullable<CreateOrientation>;
};

type RoleChoiceProps = Omit<
  RelationshipRoleQuestionProps,
  "committedCustomName" | "orientations" | "pair"
> & {
  orientations: readonly CreateOrientation[];
  pair: RelationshipRolePair;
};

export function RelationshipRoleQuestion({
  committedCustomName,
  errorId,
  groupRef,
  onRoleChange,
  orientations = CREATE_ORIENTATIONS,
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
  const preview =
    edge === null || (edge.directionality === "symmetric" && edge.customName === null)
      ? null
      : text.richSummary(edge, (chunks) => (
          <strong className="font-semibold text-ink">{chunks}</strong>
        ));
  const announcement = useDebouncedValue(
    announcedEdge === null ? "" : text.summary(announcedEdge),
    RELATIONSHIP_ROLE_QUESTION.announceDelayMs,
  );

  return (
    <>
      {pair !== null &&
      resolveRelationshipDirectionality(pair) === "directed" &&
      orientations.length > 1 ? (
        <RoleChoice
          errorId={errorId}
          groupRef={groupRef}
          onRoleChange={onRoleChange}
          orientations={orientations}
          pair={pair}
          questionId={questionId}
          role={role}
        />
      ) : null}
      {preview === null ? null : <RolePreview summary={preview} />}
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
  orientations,
  pair,
  questionId,
  role,
}: RoleChoiceProps) {
  const t = useTranslations("relationships.editor.role");
  const text = useRelationshipSemanticsText();
  const optionIdPrefix = useId();
  const options = orientations.map((orientation) => ({
    orientation,
    participant: orientation === "forward" ? pair.source : pair.target,
  }));

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-sm font-medium text-foreground" id={questionId}>
        {text.question({ customName: collapseSpaces(pair.customType), type: pair.type })}
      </span>
      <RadioGroup
        aria-describedby={errorId ?? undefined}
        aria-invalid={errorId === null ? undefined : true}
        aria-labelledby={questionId}
        className="gap-2 sm:grid-cols-2"
        onValueChange={(next) => {
          const parsed = toCreateOrientation(next);
          if (parsed !== null) onRoleChange(parsed);
        }}
        ref={groupRef}
        required
        value={role ?? ""}
      >
        {options.map(({ orientation, participant }) => {
          const optionEdge = toRelationshipCreateEdge({ draft: pair, orientation });
          const kinSides = optionEdge === null ? null : text.kinSides(optionEdge);
          const optionId = `${optionIdPrefix}-${orientation}`;
          const detailId = `${optionId}-detail`;
          return (
            <Label
              className="min-w-0 cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5 leading-snug font-normal transition-colors hover:border-accent-border hover:bg-muted/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent/30 motion-reduce:transition-none max-sm:min-h-11"
              htmlFor={optionId}
              key={orientation}
            >
              <RadioGroupItem
                aria-describedby={kinSides === null ? undefined : detailId}
                className="mt-0.5 data-[state=checked]:border-primary data-[state=checked]:bg-primary dark:data-[state=checked]:bg-primary"
                id={optionId}
                value={orientation}
              />
              {kinSides === null ? (
                <span className="min-w-0 wrap-anywhere text-foreground">{participant.name}</span>
              ) : (
                <RoleOptionKinSides detailId={detailId} sides={kinSides} />
              )}
            </Label>
          );
        })}
      </RadioGroup>
      {errorId === null ? null : <FieldError error={{ message: t("required") }} id={errorId} />}
    </div>
  );
}

function RoleOptionKinSides({
  detailId,
  sides,
}: {
  detailId: string;
  sides: RelationshipCreateKinSides;
}) {
  const t = useTranslations("relationships");

  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="wrap-anywhere text-foreground">
        {t.rich("sideRole", {
          name: sides.source.name,
          role: sides.source.role,
          strong: (chunks) => <span className="font-medium">{chunks}</span>,
        })}
      </span>
      <span aria-hidden className="text-xs wrap-anywhere text-muted-foreground" id={detailId}>
        {t.rich("sideRole", {
          name: sides.target.name,
          role: sides.target.role,
          strong: (chunks) => chunks,
        })}
      </span>
    </span>
  );
}

function RolePreview({ summary }: { summary: ReactNode }) {
  return (
    <p className="flex min-w-0 items-start gap-2 text-sm text-foreground">
      <span aria-hidden className="flex h-5 shrink-0 items-center text-muted-foreground">
        <UiIcon name="arrow-right" size={14} />
      </span>
      <span className="min-w-0 wrap-anywhere">{summary}</span>
    </p>
  );
}
