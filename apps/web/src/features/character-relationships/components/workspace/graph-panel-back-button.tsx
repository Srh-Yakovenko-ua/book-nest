"use client";

import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const BACK_BUTTON_STYLES = {
  truncate: {
    button: "group-data-compact/panel:h-11",
    label: "min-w-0 truncate",
  },
  wrap: {
    button: "h-auto min-h-7 py-1 text-left whitespace-normal group-data-compact/panel:min-h-11",
    label: "min-w-0 wrap-anywhere",
  },
} as const;

type GraphPanelBackButtonProps = {
  nameOverflow?: keyof typeof BACK_BUTTON_STYLES;
  onBack: () => void;
} & ({ label: string } | { name: string });

export function GraphPanelBackButton(props: GraphPanelBackButtonProps) {
  const { nameOverflow = "truncate", onBack } = props;
  const t = useTranslations("relationships.workspace.panel");
  const styles = BACK_BUTTON_STYLES[nameOverflow];
  const text = "label" in props ? props.label : t("backTo", { name: props.name });

  return (
    <Button
      className={cn("-ml-2 max-w-full shrink-0 self-start", styles.button)}
      data-graph-panel-back
      onClick={onBack}
      size="sm"
      type="button"
      variant="ghost"
    >
      <ChevronLeft aria-hidden />
      <span className={styles.label}>{text}</span>
    </Button>
  );
}
