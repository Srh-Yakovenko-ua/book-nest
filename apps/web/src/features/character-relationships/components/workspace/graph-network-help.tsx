"use client";

import {
  EyeOff,
  LayoutGrid,
  Link2,
  ListFilter,
  Network,
  Route,
  Search,
  UsersRound,
  ZoomIn,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { GraphHelpSteps } from "./graph-help-panel";

const NETWORK_HELP_STEPS = [
  { icon: Network, key: "explore" },
  { icon: UsersRound, key: "groups" },
  { icon: Search, key: "search" },
  { icon: Link2, key: "links" },
  { icon: LayoutGrid, key: "view" },
  { icon: ListFilter, key: "filters" },
  { icon: Route, key: "path" },
  { icon: ZoomIn, key: "zoom" },
  { icon: EyeOff, key: "spoilers" },
] as const;

export function GraphNetworkHelp() {
  const t = useTranslations("relationships.workspace.networkControls.help.steps");

  return (
    <GraphHelpSteps
      steps={NETWORK_HELP_STEPS.map(({ icon, key }) => ({
        icon,
        key,
        text: t(`${key}.text`),
        title: t(`${key}.title`),
      }))}
    />
  );
}
