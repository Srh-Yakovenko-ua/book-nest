"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { FormDialogBody, FormDialogFrame } from "@/components/form-dialog-frame";
import { Skeleton } from "@/components/ui/skeleton";
import { type FormDialogControls, useFormDialog } from "@/hooks/use-form-dialog";

import { useProfile } from "../api/use-profile";
import { ProfileEditForm } from "./profile-edit-form";
import { ProfileLoadError } from "./profile-load-error";

type ProfileEditDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  returnFocusRef: RefObject<Nullable<HTMLElement>>;
};

export function ProfileEditDialog({ onOpenChange, open, returnFocusRef }: ProfileEditDialogProps) {
  const t = useTranslations("profile.dialog");
  const { form, frame } = useFormDialog({ onClose: () => onOpenChange(false), open });

  function returnFocusToEntryPoint(event: Event) {
    const entryPoint = returnFocusRef.current;
    if (entryPoint === null || !entryPoint.isConnected) return;
    event.preventDefault();
    entryPoint.focus();
  }

  return (
    <FormDialogFrame
      {...frame}
      description={t("description")}
      isDescriptionHidden
      onCloseAutoFocus={returnFocusToEntryPoint}
      size="extended"
      title={t("title")}
    >
      <ProfileEditBody {...form} />
    </FormDialogFrame>
  );
}

function ProfileEditBody(controls: FormDialogControls) {
  const profile = useProfile();

  if (profile.data !== undefined) {
    return (
      <ProfileEditForm
        {...controls}
        profile={profile.data}
        refetchError={
          profile.isRefetchError
            ? { isRetrying: profile.isRefetching, onRetry: () => void profile.refetch() }
            : null
        }
      />
    );
  }

  return (
    <FormDialogBody>
      {profile.isError ? (
        <ProfileLoadError onRetry={() => void profile.refetch()} />
      ) : (
        <ProfileEditSkeleton />
      )}
    </FormDialogBody>
  );
}

function ProfileEditSkeleton() {
  const t = useTranslations("profile");

  return (
    <div className="flex flex-col gap-4" role="status">
      <span className="sr-only">{t("loading")}</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-10 w-full" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-10 w-full" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-20 w-full" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-48" />
      </div>
    </div>
  );
}
