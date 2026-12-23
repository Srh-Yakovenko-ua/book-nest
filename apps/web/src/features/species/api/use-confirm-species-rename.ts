"use client";

import { OwnSpeciesListSchema } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";

import { speciesControllerListOwn } from "@/shared/api/generated/endpoints/species/species";

import { useSpeciesLocale } from "../model/use-species-locale";
import { speciesChangeEffects } from "./species-change-effects";

export function useConfirmSpeciesRename() {
  const queryClient = useQueryClient();
  const locale = useSpeciesLocale();

  return async ({ name, speciesId }: { name: string; speciesId: string }): Promise<boolean> => {
    const { items } = OwnSpeciesListSchema.parse(await speciesControllerListOwn({ locale }));
    if (items.find((species) => species.id === speciesId)?.name !== name) return false;
    void speciesChangeEffects.speciesChanged(queryClient, { change: "renamed" });
    return true;
  };
}
