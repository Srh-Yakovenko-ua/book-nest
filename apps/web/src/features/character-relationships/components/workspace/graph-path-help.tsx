"use client";

import { Eye, Route, Search } from "lucide-react";
import { useTranslations } from "next-intl";

import type { GraphPathSearchMode } from "../../model/workspace/graph-path-status";

import { GraphHelpSteps } from "./graph-help-panel";

export function GraphPathHelp({ mode }: { mode: GraphPathSearchMode }) {
  const t = useTranslations("relationships.workspace.path.help.steps");

  return (
    <GraphHelpSteps
      steps={[
        { icon: Search, key: "start", text: t(`start.${mode}`), title: t("start.title") },
        { icon: Route, key: "read", text: t("read.text"), title: t("read.title") },
        { icon: Eye, key: "context", text: t("context.text"), title: t("context.title") },
      ]}
    />
  );
}
