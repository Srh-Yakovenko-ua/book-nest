"use client";

import type { Ref } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

type CharacterExploreErrorProps = {
  onRetry: () => void;
  retryButtonRef: Ref<HTMLButtonElement>;
};

export function CharacterExploreError({ onRetry, retryButtonRef }: CharacterExploreErrorProps) {
  const t = useTranslations("characters.page.hub.explore");
  const tCommon = useTranslations("common");

  return (
    <div className="flex flex-col items-start gap-2" role="alert">
      <p className="text-sm text-muted-foreground">{t("error")}</p>
      <Button onClick={onRetry} ref={retryButtonRef} size="sm" variant="outline">
        <UiIcon name="refresh" size={14} />
        {tCommon("retry")}
      </Button>
    </div>
  );
}
