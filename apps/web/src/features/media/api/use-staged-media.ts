"use client";

import type { Nullable } from "@app/shared";

import { useEffect, useEffectEvent, useRef } from "react";

import { mediaControllerDelete } from "@/shared/api/generated/endpoints/media/media";

type StagedMediaOptions = {
  isBusy: boolean;
  isUnresolved: boolean;
};

export function discardUploadedMedia(mediaId: string) {
  void mediaControllerDelete(mediaId).catch(() => undefined);
}

export function useStagedMedia({ isBusy, isUnresolved }: StagedMediaOptions) {
  const stagedRef = useRef<ReadonlySet<string>>(new Set());

  useEffect(() => {
    if (isUnresolved) stagedRef.current = new Set();
  }, [isUnresolved]);

  const discardStaged = useEffectEvent(() => {
    if (isBusy) return;
    for (const mediaId of stagedRef.current) discardUploadedMedia(mediaId);
    stagedRef.current = new Set();
  });

  useEffect(() => () => discardStaged(), []);

  return {
    keep(savedMediaId: Nullable<string> | undefined) {
      stagedRef.current = new Set([...stagedRef.current].filter((id) => id !== savedMediaId));
    },
    stage(mediaId: string) {
      stagedRef.current = new Set([...stagedRef.current, mediaId]);
    },
  };
}
