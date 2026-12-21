"use client";

import type { TimelineView } from "@app/shared";

import { TimelineDeleteStrategySchema } from "@app/shared";
import { useTranslations } from "next-intl";
import { useId } from "react";

import { UiIcon } from "@/components/icons";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { markerStyle } from "../model/color-key";
import { useTimelineLineLabel } from "../model/timeline-line-label";

export type TimelineDeleteChoice =
  | { acknowledged: boolean; kind: "delete" }
  | { kind: "move"; targetTimelineId: string }
  | { kind: "none" };

type DeleteTimelineStrategyFieldsProps = {
  choice: TimelineDeleteChoice;
  disabled: boolean;
  onChoiceChange: (choice: TimelineDeleteChoice) => void;
  otherLines: readonly TimelineView[];
};

const OPTION_CARD = "flex flex-col gap-3 rounded-lg border p-3 transition-colors";

const OPTION_ROW = "flex cursor-pointer items-start gap-3 has-disabled:cursor-not-allowed";

export function DeleteTimelineStrategyFields({
  choice,
  disabled,
  onChoiceChange,
  otherLines,
}: DeleteTimelineStrategyFieldsProps) {
  const t = useTranslations("timeline.manage.deleteLine");
  const idBase = useId();
  const ids = {
    acknowledge: `${idBase}-acknowledge`,
    delete: `${idBase}-delete`,
    move: `${idBase}-move`,
  } as const;

  function selectStrategy(value: string) {
    const parsed = TimelineDeleteStrategySchema.safeParse(value);
    if (!parsed.success) return;
    if (parsed.data === "delete") {
      onChoiceChange({ acknowledged: false, kind: "delete" });
      return;
    }
    const preselected = otherLines.find((line) => line.isDefault) ?? otherLines[0];
    onChoiceChange({ kind: "move", targetTimelineId: preselected?.id ?? "" });
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-3 text-sm font-medium text-foreground">{t("strategyLegend")}</legend>
      <RadioGroup
        disabled={disabled}
        onValueChange={selectStrategy}
        value={choice.kind === "none" ? "" : choice.kind}
      >
        <div
          className={cn(
            OPTION_CARD,
            choice.kind === "delete" ? "border-destructive bg-destructive/5" : "border-border",
          )}
        >
          <label className={OPTION_ROW} htmlFor={ids.delete}>
            <RadioGroupItem
              aria-describedby={`${ids.delete}-description`}
              aria-labelledby={`${ids.delete}-title`}
              className="mt-0.5"
              id={ids.delete}
              value="delete"
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm leading-none font-medium" id={`${ids.delete}-title`}>
                {t("strategyDelete")}
              </span>
              <span className="text-xs text-muted-foreground" id={`${ids.delete}-description`}>
                {t("strategyDeleteDescription")}
              </span>
            </span>
          </label>
          {choice.kind === "delete" ? (
            <label
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-secondary/50 px-3 py-2"
              htmlFor={ids.acknowledge}
            >
              <Checkbox
                checked={choice.acknowledged}
                disabled={disabled}
                id={ids.acknowledge}
                onCheckedChange={(value) =>
                  onChoiceChange({ acknowledged: value === true, kind: "delete" })
                }
              />
              <span className="text-sm text-foreground">{t("acknowledgeDelete")}</span>
            </label>
          ) : null}
        </div>

        {otherLines.length > 0 ? (
          <div
            className={cn(
              OPTION_CARD,
              choice.kind === "move" ? "border-brand bg-brand/5" : "border-border",
            )}
          >
            <label className={OPTION_ROW} htmlFor={ids.move}>
              <RadioGroupItem
                aria-describedby={`${ids.move}-description`}
                aria-labelledby={`${ids.move}-title`}
                className="mt-0.5"
                id={ids.move}
                value="move"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm leading-none font-medium" id={`${ids.move}-title`}>
                  {t("strategyMove")}
                </span>
                <span className="text-xs text-muted-foreground" id={`${ids.move}-description`}>
                  {t("strategyMoveDescription")}
                </span>
              </span>
            </label>
            {choice.kind === "move" ? (
              <MoveTargetField
                disabled={disabled}
                onTargetChange={(targetTimelineId) =>
                  onChoiceChange({ kind: "move", targetTimelineId })
                }
                otherLines={otherLines}
                targetTimelineId={choice.targetTimelineId}
              />
            ) : null}
          </div>
        ) : null}
      </RadioGroup>
    </fieldset>
  );
}

function MoveTargetField({
  disabled,
  onTargetChange,
  otherLines,
  targetTimelineId,
}: {
  disabled: boolean;
  onTargetChange: (targetTimelineId: string) => void;
  otherLines: readonly TimelineView[];
  targetTimelineId: string;
}) {
  const t = useTranslations("timeline.manage.deleteLine");
  const lineLabel = useTimelineLineLabel();
  const validTarget = otherLines.some((line) => line.id === targetTimelineId);
  const targetId = useId();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Label htmlFor={targetId}>{t("targetLabel")}</Label>
        <Select
          disabled={disabled}
          onValueChange={onTargetChange}
          value={validTarget ? targetTimelineId : ""}
        >
          <SelectTrigger className="h-11 w-full data-[size=default]:h-11" id={targetId}>
            <SelectValue placeholder={t("targetPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            {otherLines.map((line) => (
              <SelectItem key={line.id} value={line.id}>
                <span
                  aria-hidden
                  className="size-2 rounded-full"
                  style={markerStyle(line.colorKey)}
                />
                {lineLabel.ofLine(line)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="flex items-start gap-2 rounded-md bg-warning/10 px-3 py-2 text-sm text-foreground">
        <UiIcon className="mt-0.5 shrink-0" name="alert-triangle" size={16} />
        <span className="min-w-0 wrap-break-word">{t("moveRestoreNote")}</span>
      </p>
    </div>
  );
}
