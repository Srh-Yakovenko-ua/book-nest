"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";

import { FormBanner } from "@/components/form-banner";
import { Button } from "@/components/ui/button";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";

import { useResendVerification } from "../api/use-resend-verification";
import { useSubmitLock } from "../hooks/use-submit-lock";
import { type AuthErrorKey, resolveServerError } from "../lib/auth-error-messages";
import {
  ResendVerificationFormSchema,
  type ResendVerificationFormValues,
} from "../model/form-schemas";
import { AuthFieldError } from "./auth-field-error";
import { AuthHeading } from "./auth-heading";
import { AuthTextField } from "./auth-text-field";

type ResendVerificationFormProps = {
  defaultEmail?: string;
  standalone?: boolean;
};

export function ResendVerificationForm({
  defaultEmail = "",
  standalone = false,
}: ResendVerificationFormProps) {
  const t = useTranslations("auth");
  const resend = useResendVerification();
  const submitLock = useSubmitLock();
  const formRef = useRef<HTMLFormElement>(null);
  const [formMessageKey, setFormMessageKey] = useState<AuthErrorKey | null>(null);

  const {
    formState: { errors, submitCount },
    handleSubmit,
    register,
    setError,
  } = useForm<ResendVerificationFormValues>({
    defaultValues: { email: defaultEmail },
    mode: "onTouched",
    resolver: zodResolver(ResendVerificationFormSchema),
    reValidateMode: "onChange",
    shouldFocusError: false,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: resend.isPending });

  const onSubmit = handleSubmit((values) => {
    if (!submitLock.acquire()) return;
    setFormMessageKey(null);
    resend.mutate(values, {
      onError: (error) => {
        const resolved = resolveServerError({ error, fields: { email: "errors.emailInvalid" } });
        for (const { field, key } of resolved.fieldErrors) {
          setError(field, { message: key });
        }
        setFormMessageKey(resolved.formMessageKey);
      },
      onSettled: submitLock.release,
    });
  });

  const pending = resend.isPending;

  const body = resend.isSuccess ? (
    <FormBanner variant="success">{t("resend.success")}</FormBanner>
  ) : (
    <form noValidate onSubmit={onSubmit} ref={formRef}>
      {formMessageKey ? (
        <FormBanner className="mb-4" variant="error">
          {t(formMessageKey)}
        </FormBanner>
      ) : null}
      <div className="mb-4">
        <AuthTextField
          aria-describedby={errors.email ? "resend-email-error" : undefined}
          aria-invalid={errors.email !== undefined}
          autoComplete="email"
          error={<AuthFieldError error={errors.email} field="email" id="resend-email-error" />}
          icon="mail"
          id="resend-email"
          invalid={errors.email !== undefined}
          label={t("fields.email")}
          placeholder={t("fields.emailPlaceholder")}
          type="email"
          {...register("email")}
        />
      </div>

      <Button
        className="h-12 w-full rounded-md text-base font-semibold"
        disabled={pending}
        loading={pending}
        type="submit"
      >
        {pending ? t("common.loading") : t("resend.cta")}
      </Button>
    </form>
  );

  if (!standalone) return body;

  return (
    <div className="flex flex-col">
      <AuthHeading subtitle={t("resend.subtitle")} title={t("resend.title")} />
      {body}
    </div>
  );
}
