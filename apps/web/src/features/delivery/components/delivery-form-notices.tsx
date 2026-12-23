"use client";

import { useTranslations } from "next-intl";

import { FormBanner } from "@/components/form-banner";
import { UnknownOutcomeNotice } from "@/components/unknown-outcome-notice";

import type { DeliverySubmission } from "../hooks/use-delivery-submission";

export function DeliveryFormNotices({
  submission: { formError, hasUnsavedLaterInput, notice },
}: {
  submission: Pick<DeliverySubmission, "formError" | "hasUnsavedLaterInput" | "notice">;
}) {
  const t = useTranslations("common.form");

  return (
    <>
      {formError === null ? null : <FormBanner variant="error">{formError}</FormBanner>}
      {hasUnsavedLaterInput ? <FormBanner variant="success">{t("laterInput")}</FormBanner> : null}
      <UnknownOutcomeNotice state={notice} />
    </>
  );
}
