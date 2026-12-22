"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { PickerStatusMessage } from "@/components/picker-status";

import { PickerStatus } from "@/components/picker-status";
import { assertNever } from "@/lib/assert-never";

import type { Lookup } from "../model/resolve-lookup";

export function LookupStatus({
  emptyText,
  hasOptions,
  loadingText,
  lookup,
}: {
  emptyText: Nullable<string>;
  hasOptions: boolean;
  loadingText: string;
  lookup: Lookup;
}) {
  const t = useTranslations("books.lookup");
  const tCommon = useTranslations("common");

  const emptyMessage: Nullable<PickerStatusMessage> =
    emptyText === null ? null : { text: emptyText, tone: "info" };

  function message(): Nullable<PickerStatusMessage> {
    if (lookup.isRefreshFailed) return { text: t("refreshError"), tone: "error" };
    switch (lookup.status) {
      case "empty":
        return emptyMessage;
      case "error":
        return lookup.isStale
          ? { text: loadingText, tone: "progress" }
          : { text: t("error"), tone: "error" };
      case "loading":
        return { text: loadingText, tone: "progress" };
      case "results":
        if (lookup.isStale) return { text: tCommon("updating"), tone: "progress" };
        return lookup.isEveryMatchLoaded && !hasOptions ? emptyMessage : null;
      default:
        return assertNever(lookup.status);
    }
  }

  return (
    <PickerStatus loadMoreErrorText={t("loadMoreError")} message={message()} pagination={lookup} />
  );
}
