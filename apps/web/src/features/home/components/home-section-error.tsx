import type { Nullable } from "@app/shared";
import type { Ref } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

export type HomeSectionRetry = {
  buttonRef: Ref<HTMLButtonElement>;
  isRetrying: boolean;
  onRetry: () => void;
};

type HomeSectionErrorProps = {
  retry: Nullable<LabelledHomeSectionRetry>;
  title: string;
};

type LabelledHomeSectionRetry = HomeSectionRetry & { label: string };

export function HomeSectionError({ retry, title }: HomeSectionErrorProps) {
  return (
    <div
      className="flex flex-1 flex-col items-start justify-center gap-2"
      role={retry === null ? undefined : "alert"}
    >
      <p className="flex items-start gap-2 text-sm text-foreground">
        <UiIcon
          aria-hidden
          className="mt-0.5 shrink-0 text-warning"
          name="alert-circle"
          size={16}
        />
        {title}
      </p>
      {retry === null ? null : <HomeSectionRetryButton {...retry} />}
    </div>
  );
}

function HomeSectionRetryButton({
  buttonRef,
  isRetrying,
  label,
  onRetry,
}: LabelledHomeSectionRetry) {
  return (
    <Button loading={isRetrying} onClick={onRetry} ref={buttonRef} size="sm" variant="secondary">
      <UiIcon aria-hidden name="refresh" size={14} />
      {label}
    </Button>
  );
}
