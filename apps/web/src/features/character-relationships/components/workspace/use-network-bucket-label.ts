"use client";

import { useTranslations } from "next-intl";

import { assertNever } from "@/lib/assert-never";

import type { NetworkBucketLabel } from "../../model/workspace/graph-network-index";

export function useNetworkBucketLabel(): (label: NetworkBucketLabel) => string {
  const t = useTranslations("relationships.workspace.cluster");

  return (label) => {
    switch (label.kind) {
      case "group":
        return label.name ?? t("groupHidden");
      case "ungrouped":
        return t("ungrouped");
      default:
        return assertNever(label);
    }
  };
}
