"use client";

import type { ReactNode } from "react";

import { UiIcon } from "@/components/icons";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";

import type { RelationshipRevealControl } from "../model/relationship-reveal";

const REVEAL_BUTTON_ICONS = {
  hide: "eye-off",
  show: "eye",
} as const;

type RelationshipRevealButtonProps = {
  action: keyof typeof REVEAL_BUTTON_ICONS;
  children: ReactNode;
  control: RelationshipRevealControl;
  isPending?: boolean;
  onClick: () => void;
};

export function RelationshipRevealButton({
  action,
  children,
  control,
  isPending = false,
  onClick,
}: RelationshipRevealButtonProps) {
  return (
    <Button
      aria-busy={isPending || undefined}
      className="aria-busy:cursor-progress max-sm:min-h-11"
      data-relationship-reveal={control}
      onClick={isPending ? undefined : onClick}
      size="sm"
      type="button"
      variant={action === "show" ? "secondary" : "ghost"}
    >
      {isPending ? <Spinner size="sm" /> : <UiIcon name={REVEAL_BUTTON_ICONS[action]} size={14} />}
      {children}
    </Button>
  );
}
