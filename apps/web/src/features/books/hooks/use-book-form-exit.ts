"use client";

import type { Nullable } from "@app/shared";

import { useRef, useState } from "react";

import {
  type CloseGuardDraft,
  useCloseGuard,
  useReleaseOrphanedHistorySentinel,
} from "@/hooks/use-close-guard";
import { useLinkLeaveGuard } from "@/hooks/use-link-leave-guard";
import { useRouter } from "@/i18n/navigation";

type BookFormExitOptions = Required<CloseGuardDraft> & {
  cancelHref: string;
  focusFallback: () => void;
  onLeave: () => void;
};

export function useBookFormExit({
  cancelHref,
  focusFallback,
  isDirty,
  isPending,
  isUnresolved,
  onLeave,
}: BookFormExitOptions) {
  const router = useRouter();
  const savedHrefRef = useRef<Nullable<string>>(null);
  const [isLeaving, setLeaving] = useState(false);

  useReleaseOrphanedHistorySentinel();
  const guard = useCloseGuard({
    focusFallback,
    guardHistory: true,
    isDirty,
    isOpen: !isLeaving,
    isPending,
    isUnresolved,
    onClose: () => {
      setLeaving(true);
      onLeave();
    },
    onLeave: () => router.push(savedHrefRef.current ?? cancelHref),
  });
  useLinkLeaveGuard({
    isGuarding: !isLeaving && (isDirty || isPending || isUnresolved),
    onLeaveAttempt: ({ href, locale }) => guard.requestExit(() => router.push(href, { locale })),
  });

  function leaveSaved(href: string) {
    savedHrefRef.current = href;
    guard.close();
  }

  return {
    discardDialog: guard.discardDialog,
    isLeaving,
    leaveSaved,
    requestCancel: guard.requestClose,
  };
}
