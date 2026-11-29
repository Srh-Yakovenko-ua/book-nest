"use client";

import { FileText, Info, type LucideIcon, Route, Target, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";

import type { GraphPersonMode } from "../../model/workspace/graph-workspace-params";
import type { WorkspaceWidthClass } from "./use-workspace-width-class";

import { GraphDetailsPanel } from "./graph-details-panel";
import { useCanvasFitHeight } from "./use-canvas-fit-height";

const HELP_STEPS = [
  { icon: UserRound, key: "character" },
  { icon: Target, key: "depth" },
  { icon: FileText, key: "details" },
  { icon: Route, key: "path" },
] as const satisfies readonly { icon: LucideIcon; key: string }[];

type GraphPersonHelpPanelProps = {
  id: string;
  onClose: () => void;
  onRestoreFocus: () => void;
  open: boolean;
  personMode: GraphPersonMode;
  widthClass: WorkspaceWidthClass;
};

export function GraphPersonHelpPanel({
  id,
  onClose,
  onRestoreFocus,
  open,
  personMode,
  widthClass,
}: GraphPersonHelpPanelProps) {
  const t = useTranslations("relationships.workspace.help");
  const isCompact = widthClass === "compact";
  const fitRef = useCanvasFitHeight(open && personMode === "map" && !isCompact);

  const panel = (
    <GraphDetailsPanel
      appearance="person"
      autoFocus
      headingVariant="display"
      id={id}
      labels={{ close: t("panel.close"), description: t("panel.description") }}
      mediumPlacement="column"
      onClose={onClose}
      onRestoreFocus={onRestoreFocus}
      open={open}
      title={t("title")}
      widthClass={widthClass}
    >
      <ul className="flex flex-col divide-y divide-border">
        {HELP_STEPS.map(({ icon: Icon, key }) => (
          <li className="flex gap-3 py-4 first:pt-0" key={key}>
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
              <Icon aria-hidden className="size-5" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="font-heading text-base font-semibold text-ink">
                {t(`panel.steps.${key}.title`)}
              </h3>
              <p className="text-sm text-muted-foreground">{t(`panel.steps.${key}.text`)}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex gap-3 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
        <p>{t("panel.note")}</p>
      </div>
    </GraphDetailsPanel>
  );

  if (isCompact) return panel;
  return open ? (
    <div className="relative graph-person-canvas w-90 shrink-0" ref={fitRef}>
      {panel}
    </div>
  ) : null;
}
