"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

export type HomeMemoryVisibility = "hidden" | "ordinary" | "revealed";

type HomeMemoryReveal = {
  announcement: string;
  focusWhenToggled: (element: Nullable<HTMLButtonElement>) => void;
  hide: () => void;
  reveal: () => void;
  visibility: HomeMemoryVisibility;
};

type HomeMemoryRevealInput = {
  isSpoiler: boolean;
  version: string;
};

export function useHomeMemoryReveal({
  isSpoiler,
  version,
}: HomeMemoryRevealInput): HomeMemoryReveal {
  const t = useTranslations("common.spoiler");
  const [revealedVersion, setRevealedVersion] = useState<Nullable<string>>(null);
  const [announcement, setAnnouncement] = useState("");
  const isFocusRequestedRef = useRef(false);

  function visibility(): HomeMemoryVisibility {
    if (!isSpoiler) return "ordinary";
    return revealedVersion === version ? "revealed" : "hidden";
  }

  return {
    announcement,
    focusWhenToggled: (element) => {
      if (element === null || !isFocusRequestedRef.current) return;
      isFocusRequestedRef.current = false;
      element.focus();
    },
    hide: () => {
      isFocusRequestedRef.current = true;
      setRevealedVersion(null);
      setAnnouncement(t("concealed"));
    },
    reveal: () => {
      isFocusRequestedRef.current = true;
      setRevealedVersion(version);
      setAnnouncement(t("revealed"));
    },
    visibility: visibility(),
  };
}
