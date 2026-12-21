import type { ReactNode, Ref } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SpoilerGateReveal = {
  isPending?: boolean;
  label: string;
  onReveal: (trigger: HTMLButtonElement) => void;
  ref?: Ref<HTMLButtonElement>;
};

export type SpoilerGateVariant = keyof typeof SPOILER_GATE_STYLES.variants;

type SpoilerGateActionProps =
  { action: ReactNode; reveal?: never } | { action?: never; reveal: SpoilerGateReveal };

type SpoilerGateProps = SpoilerGateActionProps & {
  className?: string;
  description?: string;
  title: string;
  variant?: SpoilerGateVariant;
};

const SPOILER_GATE_STYLES = {
  circle: "inline-flex shrink-0 items-center justify-center rounded-full bg-accent text-icon",
  shell: "rounded-lg border border-dashed border-border bg-secondary/30",
  variants: {
    compact: {
      action: "shrink-0",
      circle: "size-6",
      container: "flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 p-3 text-left",
      copy: "flex min-w-0 flex-1 basis-40 flex-col gap-0.5",
      iconSize: 14,
    },
    whole: {
      action: "",
      circle: "size-9",
      container: "flex flex-col items-center justify-center gap-2 p-4 text-center sm:px-6",
      copy: "flex max-w-xs flex-col items-center gap-1",
      iconSize: 18,
    },
  },
} as const;

export function SpoilerGate({
  action,
  className,
  description,
  reveal,
  title,
  variant = "whole",
}: SpoilerGateProps) {
  const styles = SPOILER_GATE_STYLES.variants[variant];

  return (
    <div className={cn(SPOILER_GATE_STYLES.shell, styles.container, className)}>
      <span className={cn(SPOILER_GATE_STYLES.circle, styles.circle)}>
        <UiIcon name="eye-off" size={styles.iconSize} />
      </span>
      <div className={styles.copy}>
        <p className="text-sm font-medium text-ink">{title}</p>
        {description === undefined ? null : (
          <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      <div className={styles.action}>
        {reveal === undefined ? (
          action
        ) : (
          <SpoilerRevealButton
            buttonRef={reveal.ref}
            isPending={reveal.isPending ?? false}
            label={reveal.label}
            onReveal={reveal.onReveal}
          />
        )}
      </div>
    </div>
  );
}

function SpoilerRevealButton({
  buttonRef,
  isPending,
  label,
  onReveal,
}: {
  buttonRef: SpoilerGateReveal["ref"];
  isPending: boolean;
  label: string;
  onReveal: SpoilerGateReveal["onReveal"];
}) {
  return (
    <Button
      className="h-11 sm:h-8"
      loading={isPending}
      onClick={(event) => onReveal(event.currentTarget)}
      ref={buttonRef}
      size="sm"
      type="button"
      variant="secondary"
    >
      {isPending ? null : <UiIcon name="eye" size={14} />}
      {label}
    </Button>
  );
}
