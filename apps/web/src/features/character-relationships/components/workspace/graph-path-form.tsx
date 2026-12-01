"use client";

import type { Nullable } from "@app/shared";

import { ArrowDownUp, ArrowLeftRight, Route } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import type { GraphWorkspaceEndpoint } from "../../api/use-graph-workspace-queries";
import type { RelationshipParticipant } from "../../model/relationship-form-schema";
import type {
  GraphPathEndpointKey,
  GraphPathSearchMode,
  GraphPathStatus,
} from "../../model/workspace/graph-path-status";
import type { GraphWorkspaceParams } from "../../model/workspace/graph-workspace-params";

import { RelationshipParticipantPicker } from "../relationship-participant-picker";
import { GRAPH_PATH_IDS, toGraphPathExplanationId } from "./graph-path-ids";

type GraphPathFieldProps = {
  bookId: string;
  endpoint: GraphWorkspaceEndpoint | undefined;
  excludedId: Nullable<string>;
  fieldKey: GraphPathEndpointKey;
  hint: Nullable<string>;
  onClear: () => void;
  onPick: (participant: RelationshipParticipant) => void;
};

type GraphPathFormProps = {
  bookId: string;
  endpoints: Record<GraphPathEndpointKey, { data: GraphWorkspaceEndpoint | undefined }>;
  isPairReady: boolean;
  mode: GraphPathSearchMode;
  onClear: (key: GraphPathEndpointKey) => void;
  onPick: (pick: { key: GraphPathEndpointKey; participant: RelationshipParticipant }) => void;
  onRun: () => void;
  onSwap: () => void;
  params: Pick<GraphWorkspaceParams, GraphPathEndpointKey>;
  status: GraphPathStatus;
};

export function GraphPathForm({
  bookId,
  endpoints,
  isPairReady,
  mode,
  onClear,
  onPick,
  onRun,
  onSwap,
  params,
  status,
}: GraphPathFormProps) {
  const t = useTranslations("relationships.workspace.path");
  const emptyField = status.kind === "partial" ? status.emptyField : null;
  const hint = t(`hint.${mode}`);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <GraphPathField
          bookId={bookId}
          endpoint={endpoints.from.data}
          excludedId={params.to}
          fieldKey="from"
          hint={emptyField === "from" ? hint : null}
          onClear={() => onClear("from")}
          onPick={(participant) => onPick({ key: "from", participant })}
        />
        <Button
          aria-label={t("swap")}
          className="size-11 self-center sm:mt-5 sm:size-10 sm:self-start"
          disabled={!isPairReady}
          onClick={onSwap}
          size="icon"
          type="button"
          variant="outline"
        >
          <ArrowDownUp aria-hidden className="sm:hidden" />
          <ArrowLeftRight aria-hidden className="hidden sm:block" />
        </Button>
        <GraphPathField
          bookId={bookId}
          endpoint={endpoints.to.data}
          excludedId={params.from}
          fieldKey="to"
          hint={emptyField === "to" ? hint : null}
          onClear={() => onClear("to")}
          onPick={(participant) => onPick({ key: "to", participant })}
        />
      </div>
      {mode === "manual" ? (
        <Button
          aria-describedby={isPairReady ? undefined : toGraphPathExplanationId(status)}
          className="h-11 w-full sm:h-10 sm:w-auto sm:self-start"
          disabled={!isPairReady}
          onClick={onRun}
          type="button"
        >
          <Route aria-hidden />
          {t("run")}
        </Button>
      ) : null}
    </div>
  );
}

function GraphPathField({
  bookId,
  endpoint,
  excludedId,
  fieldKey,
  hint,
  onClear,
  onPick,
}: GraphPathFieldProps) {
  const t = useTranslations("relationships.workspace.path");
  const id = GRAPH_PATH_IDS.fields[fieldKey];

  return (
    <div className="flex min-w-0 flex-col gap-1.5 sm:flex-1">
      <Label htmlFor={id}>{t(fieldKey)}</Label>
      <RelationshipParticipantPicker
        bookId={bookId}
        clear={{ label: t(`clearField.${fieldKey}`), onClear }}
        describedBy={hint === null ? undefined : GRAPH_PATH_IDS.hint}
        excludedIds={excludedId === null ? [] : [excludedId]}
        id={id}
        invalid={endpoint?.kind === "unavailable"}
        noMatchesHint={t("noMatchesHint")}
        onBlur={() => undefined}
        onChange={onPick}
        value={endpoint?.kind === "valid" ? endpoint.participant : null}
      />
      {hint === null ? null : (
        <p className="text-sm text-muted-foreground" id={GRAPH_PATH_IDS.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}
