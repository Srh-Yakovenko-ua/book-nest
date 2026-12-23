"use client";

import type { Nullable } from "@app/shared";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";

import { FormBanner } from "@/components/form-banner";
import { Button } from "@/components/ui/button";
import { useInvalidFieldFocus } from "@/hooks/use-invalid-field-focus";
import { Link } from "@/i18n/navigation";

import { useForgotPassword } from "../api/use-forgot-password";
import { useSubmitLock } from "../hooks/use-submit-lock";
import { type AuthErrorKey, resolveServerError } from "../lib/auth-error-messages";
import { DEFAULT_RESEND_COOLDOWN_SECONDS } from "../lib/resend-cooldown";
import { ForgotPasswordFormSchema, type ForgotPasswordFormValues } from "../model/form-schemas";
import { AuthFieldError } from "./auth-field-error";
import { AuthHeading } from "./auth-heading";
import { AuthStepper } from "./auth-stepper";
import { AuthTextField } from "./auth-text-field";
import { EmailSentPanel } from "./email-sent-panel";

type SentLink = { cooldownSeconds: number; email: string };

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const forgot = useForgotPassword();
  const submitLock = useSubmitLock();
  const [sent, setSent] = useState<Nullable<SentLink>>(null);
  const [formMessageKey, setFormMessageKey] = useState<Nullable<AuthErrorKey>>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const returnedToRequestStep = useRef(false);

  const {
    formState: { errors, submitCount },
    handleSubmit,
    register,
    setError,
  } = useForm<ForgotPasswordFormValues>({
    defaultValues: { email: "" },
    mode: "onTouched",
    resolver: zodResolver(ForgotPasswordFormSchema),
    reValidateMode: "onChange",
    shouldFocusError: false,
  });
  useInvalidFieldFocus({ attempt: submitCount, containerRef: formRef, isBusy: forgot.isPending });

  async function requestLink({ email }: ForgotPasswordFormValues): Promise<Nullable<number>> {
    if (!submitLock.acquire()) return null;
    setFormMessageKey(null);
    try {
      const result = await forgot.mutateAsync({ email });
      const cooldownSeconds = result.cooldownSeconds ?? DEFAULT_RESEND_COOLDOWN_SECONDS;
      setSent({ cooldownSeconds, email });
      return cooldownSeconds;
    } catch (error) {
      const resolved = resolveServerError({ error, fields: { email: "errors.emailInvalid" } });
      for (const { field, key } of resolved.fieldErrors) {
        setError(field, { message: key });
      }
      setFormMessageKey(resolved.formMessageKey);
      return null;
    } finally {
      submitLock.release();
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    await requestLink(values);
  });

  const backToRequestStep = () => {
    setSent(null);
    setFormMessageKey(null);
    forgot.reset();
    returnedToRequestStep.current = true;
  };

  const pending = forgot.isPending;
  const onEmailStep = sent !== null;

  useEffect(() => {
    if (onEmailStep) return;
    if (!returnedToRequestStep.current) return;
    returnedToRequestStep.current = false;
    emailInputRef.current?.focus();
  }, [onEmailStep]);

  const { ref: registerEmailRef, ...emailField } = register("email");
  const steps = [
    { id: "request", label: t("stepper.request") },
    { id: "email", label: t("stepper.email") },
  ] as const;

  return (
    <div className="flex flex-col">
      <AuthStepper
        ariaLabel={t("stepper.label")}
        current={onEmailStep ? 1 : 0}
        onStepSelect={onEmailStep ? backToRequestStep : undefined}
        steps={steps}
      />

      {onEmailStep ? (
        <EmailSentPanel
          cooldownSeconds={sent.cooldownSeconds}
          errorText={formMessageKey === null ? undefined : t(formMessageKey)}
          hint={t("forgot.sentHint")}
          lead={t("forgot.sentLead", { email: sent.email })}
          onResend={() => requestLink({ email: sent.email })}
          resendPending={pending}
          title={t("forgot.sentTitle")}
        />
      ) : (
        <div>
          <AuthHeading subtitle={t("forgot.subtitle")} title={t("forgot.title")} />

          {formMessageKey ? (
            <FormBanner className="mb-5" variant="error">
              {t(formMessageKey)}
            </FormBanner>
          ) : null}

          <form noValidate onSubmit={onSubmit} ref={formRef}>
            <div className="mb-4">
              <AuthTextField
                aria-describedby={errors.email ? "forgot-email-error" : undefined}
                aria-invalid={errors.email !== undefined}
                autoComplete="email"
                error={
                  <AuthFieldError error={errors.email} field="email" id="forgot-email-error" />
                }
                icon="mail"
                id="forgot-email"
                invalid={errors.email !== undefined}
                label={t("fields.email")}
                placeholder={t("fields.emailPlaceholder")}
                ref={(node) => {
                  registerEmailRef(node);
                  emailInputRef.current = node;
                }}
                type="email"
                {...emailField}
              />
            </div>

            <Button
              className="h-12 w-full rounded-md text-base font-semibold"
              disabled={pending}
              loading={pending}
              type="submit"
            >
              {pending ? t("common.loading") : t("forgot.cta")}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {t("forgot.rememberPrompt")}{" "}
            <Link className="font-semibold text-primary hover:underline" href="/login">
              {t("forgot.backToLogin")}
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
