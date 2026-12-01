"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

import type { NetworkGrouping } from "../../model/workspace/graph-workspace-params";

import { GraphNetworkViewSketch } from "./graph-network-view-sketch";

const VIEW_OPTIONS = [
  "group",
  "importance",
  "components",
] as const satisfies readonly NetworkGrouping[];

type GraphNetworkViewPanelProps = {
  effective: NetworkGrouping;
  isFallback: boolean;
  isImportanceUnknown: boolean;
  onChange: (grouping: NetworkGrouping) => void;
  requested: NetworkGrouping;
};

export function GraphNetworkViewPanel({
  effective,
  isFallback,
  isImportanceUnknown,
  onChange,
  requested,
}: GraphNetworkViewPanelProps) {
  const t = useTranslations("relationships.workspace.networkControls.view");
  const tNotices = useTranslations("relationships.workspace.notices");
  const id = useId();
  const leadId = `${id}-lead`;
  const noteId = `${id}-note`;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground" id={leadId}>
        {t("lead")}
      </p>
      <RadioGroup
        aria-describedby={`${leadId} ${noteId}`}
        aria-label={t("title")}
        className="gap-2"
        onValueChange={(value) => {
          const next = VIEW_OPTIONS.find((option) => option === value);
          if (next !== undefined) onChange(next);
        }}
        value={requested}
      >
        {VIEW_OPTIONS.map((option) => {
          const itemId = `${id}-${option}`;
          const titleId = `${itemId}-title`;
          const textId = `${itemId}-text`;
          return (
            <Label
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-3 font-normal transition-colors hover:bg-muted has-data-checked:border-primary has-data-checked:bg-accent/40 motion-reduce:transition-none"
              htmlFor={itemId}
              key={option}
            >
              <RadioGroupItem
                aria-describedby={textId}
                aria-labelledby={titleId}
                className="mt-0.5"
                id={itemId}
                value={option}
              />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-sm font-medium text-foreground" id={titleId}>
                  {t(`options.${option}.title`)}
                </span>
                <span className="text-xs leading-snug text-muted-foreground" id={textId}>
                  {t(`options.${option}.text`)}
                </span>
              </span>
              <GraphNetworkViewSketch mode={option} />
            </Label>
          );
        })}
      </RadioGroup>
      <section
        aria-label={t("current")}
        className="flex flex-col gap-1 rounded-xl bg-muted p-3 text-sm"
      >
        <span className="text-xs text-muted-foreground">{t("current")}</span>
        <span className="font-medium">{t(`options.${effective}.title`)}</span>
        <div aria-live="polite" className="flex flex-col gap-1" id={noteId}>
          {isFallback ? (
            <p className="text-xs text-muted-foreground">{tNotices("fallbackComponents")}</p>
          ) : null}
          {isImportanceUnknown ? (
            <p className="text-xs text-muted-foreground">{tNotices("importanceUnknown")}</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
