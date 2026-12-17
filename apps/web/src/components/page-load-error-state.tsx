"use client";

import type { Ref } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Illustration } from "@/components/illustration";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";

type PageLoadErrorStateProps = {
  description: string;
  isRetrying?: boolean;
  onRetry: () => void;
  recoveryHref: string;
  recoveryLabel: string;
  retryButtonRef?: Ref<HTMLButtonElement>;
  title: string;
};

export function PageLoadErrorState({
  description,
  isRetrying = false,
  onRetry,
  recoveryHref,
  recoveryLabel,
  retryButtonRef,
  title,
}: PageLoadErrorStateProps) {
  const t = useTranslations("common");
  const router = useRouter();

  return (
    <div
      className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-16 text-center motion-safe:animate-in motion-safe:duration-500 motion-safe:fill-mode-both motion-safe:fade-in motion-safe:slide-in-from-bottom-2"
      role="alert"
    >
      <Illustration name="error-generic" size="sm" />
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-xl font-medium text-ink">{title}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button loading={isRetrying} onClick={onRetry} ref={retryButtonRef}>
          <UiIcon name="refresh" size={16} />
          {t("retry")}
        </Button>
        <Button onClick={() => router.push(recoveryHref)} variant="secondary">
          <UiIcon name="arrow-left" size={16} />
          {recoveryLabel}
        </Button>
      </div>
    </div>
  );
}
