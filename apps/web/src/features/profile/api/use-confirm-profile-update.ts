import type { UpdateProfileInput } from "@app/shared";

import { ProfileViewSchema } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";

import { profileControllerGetProfile } from "@/shared/api/generated/endpoints/profile/profile";

import { isProfilePatchSaved } from "../model/profile-form";
import { profileChangeEffects } from "./profile-change-effects";

export function useConfirmProfileUpdate() {
  const queryClient = useQueryClient();

  return async (patch: UpdateProfileInput): Promise<boolean> => {
    const saved = ProfileViewSchema.parse(await profileControllerGetProfile());
    if (!isProfilePatchSaved({ patch, saved })) return false;
    profileChangeEffects.profileSaved(queryClient, saved);
    return true;
  };
}
