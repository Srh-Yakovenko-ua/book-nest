"use client";

import type { SafeBookStateView } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";

import { RelationshipRevealButton } from "./relationship-reveal-button";

type RelationshipBookStateDescriptionProps = {
  canRevealDescription: boolean;
  isRevealPending: boolean;
  onRevealDescription: (state: SafeBookStateView) => void;
  state: SafeBookStateView;
};

export function RelationshipBookStateDescription({
  canRevealDescription,
  isRevealPending,
  onRevealDescription,
  state,
}: RelationshipBookStateDescriptionProps) {
  const t = useTranslations("relationships.details.history");

  return (
    <>
      {state.description === null ? null : (
        <p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-foreground">
          {state.description}
        </p>
      )}

      {state.descriptionHidden ? (
        <div className="flex flex-col items-start gap-2">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <UiIcon className="shrink-0" name="eye-off" size={14} />
            {canRevealDescription ? t("descriptionHidden") : t("descriptionGlobal")}
          </p>
          {canRevealDescription ? (
            <RelationshipRevealButton
              isPending={isRevealPending}
              onReveal={() => onRevealDescription(state)}
            >
              {t("revealDescription")}
            </RelationshipRevealButton>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
