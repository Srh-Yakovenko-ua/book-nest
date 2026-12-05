"use client";

import {
  Link,
  ListFilter,
  MousePointerClick,
  Network,
  Search,
  UsersRound,
  ZoomIn,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { GraphHelpSteps } from "./graph-help-panel";

const NETWORK_HELP_STEPS = [
  { icon: UsersRound, key: "groups" },
  { icon: Link, key: "links" },
  { icon: MousePointerClick, key: "explore" },
  { icon: Network, key: "groupMap" },
  { icon: Search, key: "search" },
  { icon: ListFilter, key: "filters" },
  { icon: ZoomIn, key: "zoom" },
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
