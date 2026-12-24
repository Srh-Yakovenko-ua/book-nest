"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { classifyMutationError, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { SessionSupersededError } from "@/lib/auth-bridge";

export function useWriteFailureToast() {
  const t = useTranslations("common.outcome");

  return ({ error, rejected }: { error: unknown; rejected: string }): void => {
    if (error instanceof SessionSupersededError) return;
    if (isApiErrorStatus(error, HTTP_STATUS.locked)) {
      toast.info(t("busy"));
      return;
    }
    if (classifyMutationError(error).kind === "rejected") {
      toast.error(rejected);
      return;
    }
    toast.warning(t("unknownTitle"), { description: t("unresolved") });
  };
}
