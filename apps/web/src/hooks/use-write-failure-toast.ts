"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { classifyMutationError } from "@/lib/api-errors";
import { SessionSupersededError } from "@/lib/auth-bridge";

export function useWriteFailureToast() {
  const t = useTranslations("common.outcome");

  return ({ error, rejected }: { error: unknown; rejected: string }): void => {
    if (error instanceof SessionSupersededError) return;
    if (classifyMutationError(error).kind === "rejected") {
      toast.error(rejected);
      return;
    }
    toast.warning(t("unknownTitle"), { description: t("unresolved") });
  };
}
